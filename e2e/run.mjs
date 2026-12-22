// Loads the built extension in Chromium and drives the real side panel against ATS fixtures.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import * as esbuild from 'esbuild';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Install Playwright first: npm i --no-save playwright && npx playwright install chromium'); process.exit(1); }

const root = join(import.meta.dirname, '..');
const out = join(import.meta.dirname, 'output');
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'dossier-e2e-'));
const ext = join(tmp, 'ext');
cpSync(join(root, 'extension/dist'), ext, { recursive: true });
// Stand-ins for grants a person would click through: activeTab on the career sites, and the dashboard address.
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json')));
manifest.host_permissions.push('https://careers.acme.test/*', 'https://initech.test/*', 'http://localhost/*');
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest));

const bundle = async (f) => (await esbuild.build({ entryPoints: [join(import.meta.dirname, 'fixtures', f)], bundle: true, write: false, jsx: 'automatic', format: 'iife', define: { 'process.env.NODE_ENV': '"production"' }, nodePaths: [join(root, 'node_modules')] })).outputFiles[0].text;
const [gh, wd] = await Promise.all([bundle('greenhouse.jsx'), bundle('workday.jsx')]);
const page = (title, script, body = '') => `<!doctype html><title>${title}</title><style>body{font:15px system-ui;max-width:640px;margin:24px auto;padding:0 16px}label{display:block;margin-top:14px}input:not([type=radio],[type=checkbox],[type=file]),textarea{width:100%;box-sizing:border-box;padding:8px}.popup{border:1px solid #aaa;background:#fff}form>div{margin-bottom:8px}</style>${body}<div id="app"></div><script>${script.replaceAll('</script', '<\\/script')}</script>`;

// Serve the dashboard under a subpath, exactly like GitHub Pages: unknown paths are 404s.
const BASE = '/internship-assistant/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((q, r) => {
  const p = q.url.split('?')[0];
  try {
    if (!p.startsWith(BASE)) throw 0;
    const f = p.slice(BASE.length) || 'index.html';
    const b = readFileSync(join(root, 'dashboard/dist', f));
    r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }).end(b);
  } catch { r.writeHead(404).end('404'); }
});
await new Promise((r) => server.listen(0, r));
const dashboardUrl = `http://localhost:${server.address().port}${BASE}`;

const ctx = await chromium.launchPersistentContext(join(tmp, 'profile'), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 900 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`,
  // Fully offline: every site below is a fixture.
  '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] });
ctx.setDefaultTimeout(15000);
const llmCalls = [];
await ctx.route(/^https:/, async (route) => {
  const u = new URL(route.request().url());
  const html = (body) => route.fulfill({ contentType: 'text/html', body });
  if (u.host === 'api.anthropic.com') {
    const body = route.request().postDataJSON();
    llmCalls.push(body);
    const q = /<question>\n([\s\S]*?)\n<\/question>/.exec(body.messages[0].content)[1];
    const id = /<experience id="([^"]+)"/.exec(body.messages[0].content)?.[1];
    return route.fulfill({ json: { id: 'msg_1', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify({ answer: `Draft ${llmCalls.length} for: ${q}`, used_ids: [id], missing: '' }) }] } });
  }
  if (u.host === 'job-boards.greenhouse.io') return html(page('Job Application for Backend Intern at Acme', gh));
  if (u.host === 'careers.acme.test') return html(page('Careers', '', '<h1>Backend Intern</h1><div class="job-description">Acme builds payment services in Go and PostgreSQL. You will own one service end to end.</div><iframe id="grnhse_iframe" style="width:100%;height:1600px;border:0" src="https://job-boards.greenhouse.io/embed/job_app?for=acme&token=42"></iframe>'));
  if (u.host === 'globex.wd5.myworkdayjobs.com') return u.pathname.startsWith('/wday/cxs/globex/Careers/job/')
    ? route.fulfill({ json: { jobPostingInfo: { title: 'Software Engineer Intern', jobDescription: '<p>Build Android apps in Kotlin.</p><ul><li>Mobile</li></ul>' }, hiringOrganization: { name: 'Globex' } } }) : html(page('Globex', wd));
  if (u.host === 'initech.test') return html(readFileSync(join(import.meta.dirname, 'fixtures/generic.html'), 'utf8'));
  return route.abort();
});

const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
const id = sw.url().split('/')[2];
const problems = [];
ctx.on('page', (p) => { p.on('pageerror', (e) => problems.push(`${p.url()}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') problems.push(`${p.url()}: ${m.text()}`); }); });

async function openPanel(target) {
  const tabId = await sw.evaluate((u) => chrome.tabs.query({}).then((ts) => ts.find((t) => t.url === u)?.id), target.url());
  assert.ok(tabId, `tab for ${target.url()}`);
  const p = await ctx.newPage();
  await p.setViewportSize({ width: 400, height: 900 });
  await p.goto(`chrome-extension://${id}/panel.html?tabId=${tabId}`);
  return p;
}
const row = (p, label) => p.locator('li[data-field]').filter({ has: p.getByRole('button', { name: label, exact: false }).first() }).first();
const field = (p, label) => p.locator(`li[data-field="${label}"]`).first();
const expectRow = async (p, label, status, text = '') => {
  const r = field(p, label);
  await r.waitFor();
  assert.equal(await r.getAttribute('data-s'), status, `${label}: ${await r.innerText()}`);
  if (text) assert.ok((await r.innerText()).includes(text), `${label} should mention "${text}": ${await r.innerText()}`);
};
const prefill = async (p) => {
  await p.getByRole('button', { name: 'Prefill this step' }).click();
  await p.waitForTimeout(100);
  await p.getByRole('button', { name: 'Prefill this step' }).and(p.locator(':enabled')).waitFor({ timeout: 45000 });
};
const text = (v) => (v && typeof v === 'object' ? v.label : v);

const tests = {
  async greenhouseEmbedded() {
    const site = await ctx.newPage();
    await site.goto('https://careers.acme.test/jobs/backend-intern');
    const form = site.frame({ url: /greenhouse/ });
    await form.locator('#first_name').waitFor();
    const p = await openPanel(site);
    await p.getByText('Greenhouse').waitFor();
    await p.getByRole('heading', { name: 'Backend Intern' }).waitFor();
    await expectRow(p, 'First Name', 'exact', 'Not on page yet');
    await prefill(p);
    const v = await form.evaluate(() => window.values);
    assert.deepEqual(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, text(x)])), {
      first_name: 'Maya', last_name: 'Okafor', email: 'maya.okafor@example.edu', country: 'United States +1', phone: '555-010-0199', 'school--0': 'University of Michigan', 'degree--0': "Bachelor's Degree",
      question_1: 'https://www.linkedin.com/in/maya-example', question_2: 'Yes', question_3: 'https://github.com/maya-example', question_4: v.question_4, question_5: v.question_5, question_6: [].label, gender: null,
    });
    assert.match(v.question_4, /^Draft \d+ for: Why are you interested/);
    assert.ok(await form.evaluate(() => window.blurs.first_name), 'blur reached React');
    await expectRow(p, 'Why are you interested in this role?', 'ai-draft');
    for (const l of ['Resume/CV', 'Which offices could you work from?', 'Gender']) await expectRow(p, l, 'needs-input');
    // The posting lives on the host page, outside the iframe.
    assert.ok(llmCalls.some((c) => c.messages[0].content.includes('payment services in Go')));
    const frames = await form.evaluate(() => [...document.querySelector('[data-dossier-overlay]').shadowRoot.querySelectorAll('.frame')].map((f) => f.dataset.s));
    assert.deepEqual([...new Set(frames)].sort(), ['ai-draft', 'exact', 'needs-input']);

    assert.equal(await form.locator('.select__control--is-focused').count(), 0, 'dropdowns released focus');

    // Edit, save to archive, regenerate with chosen context, log.
    const r = field(p, 'Describe a technical project you built.');
    await r.getByRole('textbox').fill('My own final words.');
    await r.getByRole('button', { name: 'Apply to page' }).click();
    await form.waitForFunction(() => window.values.question_5 === 'My own final words.');
    await r.getByRole('button', { name: 'Save this final answer to Archive' }).click();
    await r.getByText('Saved to Archive').waitFor();
    const w = field(p, 'Why are you interested in this role?');
    await w.getByRole('button', { name: 'Regenerate with more context' }).click();
    for (const c of await w.getByRole('checkbox', { checked: true }).all()) await c.uncheck();
    await w.getByRole('checkbox', { name: 'Workshop Lead' }).check();
    await w.getByLabel('Anything to add or change?').fill('Mention teaching');
    const n = llmCalls.length;
    await w.getByRole('button', { name: 'Write draft' }).click();
    await w.getByText('Drew on Workshop Lead').waitFor();
    const last = llmCalls[n].messages[0].content;
    assert.ok(last.includes('id="exp-club"') && !last.includes('id="exp-lab"') && last.includes('Mention teaching') && last.includes('<previous_draft>'));
    await p.getByRole('button', { name: 'Mark Ready & Log to Tracker' }).click();
    await p.getByText('Logged as Reviewed').waitFor();
    assert.equal(await form.evaluate(() => window.submits), 0, 'never submitted');
    await site.setViewportSize({ width: 900, height: 1300 });
    await site.waitForTimeout(300);
    await site.screenshot({ path: join(out, 'greenhouse-page.png') });
    await p.screenshot({ path: join(out, 'greenhouse-panel.png'), fullPage: true });
  },

  async workday() {
    const site = await ctx.newPage();
    await site.goto('https://globex.wd5.myworkdayjobs.com/en-US/Careers/job/Chicago/Software-Engineer-Intern_R1/apply/applyManually');
    const p = await openPanel(site);
    await p.getByText('My Information').waitFor();
    await prefill(p);
    let v = await site.evaluate(() => window.values);
    const want = (o) => { for (const [k, x] of Object.entries(o)) assert.equal(v[k], x, k); };
    want({ country: 'United States of America', 'legalName--firstName': 'Maya', 'legalName--lastName': 'Okafor', addressLine1: '12 Elm Street', city: 'Ann Arbor', countryRegion: 'Michigan', postalCode: '48104', phoneType: 'Mobile', countryPhoneCode: 'United States of America (+1)', phoneNumber: '555-010-0199' });
    await expectRow(p, 'Have you previously worked for Globex?', 'needs-input');
    assert.equal(await site.evaluate(() => window.nexts), 0, 'never advanced');

    await site.locator('[data-automation-id="pageFooterNextButton"]').click(); // the person moves on
    await p.getByRole('button', { name: 'Re-scan Current Step' }).click();
    await p.getByText('Step 2 of 3: My Experience', { exact: true }).waitFor();
    await p.getByRole('button', { name: /^Add 1 work experience, 1 education, 3 website rows$/ }).click();
    await field(p, 'Job Title').waitFor();
    await prefill(p);
    v = await site.evaluate(() => window.values);
    want({ 'w0.title': 'Software Assistant', 'w0.co': 'Library IT Services', 'w0.cur': true, 'w0.from.m': '05', 'w0.from.y': '2025', 'e0.school': 'University of Michigan', 'e0.degree': 'Bachelors', 'e0.field': 'Computer Science', s0: 'https://www.linkedin.com/in/maya-example', s1: 'https://github.com/maya-example', s2: 'https://maya.example.dev', skills: '' });
    assert.match(v['w0.desc'], /double bookings/);
    await expectRow(p, 'Type to Add Skills', 'needs-input');
    await expectRow(p, 'Resume/CV', 'needs-input');
    assert.equal(await site.evaluate(() => window.nexts), 1, 'only the person advanced');
    assert.match(await p.locator('.job').innerText(), /Software Engineer Intern\s+Globex/);
    await p.screenshot({ path: join(out, 'workday-panel.png'), fullPage: true });
  },

  async generic() {
    const site = await ctx.newPage();
    await site.goto('https://initech.test/apply');
    const p = await openPanel(site);
    await p.getByText('Generic form').waitFor();
    await prefill(p);
    const v = await site.evaluate(() => ({ ...Object.fromEntries(new FormData(document.forms[0])), li: document.querySelector('x-field').shadowRoot.querySelector('input').value, g: document.getElementById('g').value, ce: document.getElementById('ce').textContent, submits: window.submits ?? 0 }));
    assert.match(v.ce, /^Draft \d+ for: Tell us about something you built/);
    delete v.ce;
    assert.deepEqual(v, { n: 'Maya Okafor', e: 'maya.okafor@example.edu', p: '555-010-0199', c: 'Ann Arbor', s: 'MI', website_hp: '', v: '0', li: 'https://www.linkedin.com/in/maya-example', g: 'https://github.com/typed-by-hand', submits: 0 });
    await expectRow(p, 'GitHub', 'exact', 'kept');
    await expectRow(p, 'I certify this is accurate', 'needs-input');
    await expectRow(p, 'Teams you like', 'needs-input');
    assert.equal(await p.locator('li[data-field="Website"]').count(), 0, 'honeypot ignored');
  },
};

let failed = 0;
const step = async (name, f) => { const t = Date.now(); try { await f(); console.log(`ok    ${name} (${Date.now() - t} ms)`); } catch (e) { failed++; console.log(`FAIL  ${name}\n${e.stack}`); } };
let dash;
await step('dashboard: sample data, deep link survives refresh, connects to extension', async () => {
  dash = await ctx.newPage();
  await dash.goto(dashboardUrl);
  await dash.getByRole('button', { name: 'Load sample data' }).click();
  await dash.getByText('Northwind').waitFor();
  await dash.goto(`${dashboardUrl}#/archive`);
  await dash.reload();
  await dash.getByRole('heading', { name: 'Past answers' }).waitFor();
  const s = await ctx.newPage();
  await s.goto(`chrome-extension://${id}/panel.html`);
  await s.getByRole('button', { name: 'Settings', exact: true }).click();
  await s.getByLabel('Dashboard address').fill(dashboardUrl);
  await s.getByRole('button', { name: 'Connect dashboard' }).click();
  await s.getByText(/Last synced .*3 experiences, 2 past answers/).waitFor();
  await s.getByLabel('API key').fill('sk-test-not-real');
  await s.getByRole('button', { name: 'Save drafting settings' }).click();
  await s.getByText('Drafting settings saved').waitFor();
  await s.close();
});
await Promise.all(Object.entries(tests).map(([n, f]) => step(n, f)));
await step('llm request shape', async () => {
  const c = llmCalls[0];
  assert.equal(c.output_config.format.type, 'json_schema');
  assert.equal(c.fallbacks, 'default');
  for (const { messages } of llmCalls) assert.ok(!/okafor@|555-010|Elm Street/.test(messages[0].content), 'no contact details sent');
});
await step('dashboard: receives tracker entries and archived answer', async () => {
  await dash.bringToFront();
  await dash.evaluate(() => window.dispatchEvent(new Event('focus')));
  await dash.getByText('My own final words.').waitFor();
  await dash.getByRole('link', { name: 'Applications' }).click();
  const acme = dash.getByRole('listitem').filter({ hasText: 'Backend Intern' }).filter({ hasText: /acme/i });
  assert.equal(await acme.getByRole('combobox').inputValue(), 'Reviewed');
  assert.equal(await dash.getByRole('listitem').filter({ hasText: 'Globex' }).getByRole('combobox').inputValue(), 'Prefilled');
  await dash.waitForTimeout(800);
  const left = await sw.evaluate(() => chrome.storage.local.get('outbox'));
  assert.deepEqual(left.outbox, { archive: [], applications: [] }, 'outbox acknowledged');
  assert.equal(await dash.evaluate(() => typeof chrome.storage), 'undefined');
  for (const [name, hash] of [['tracker', '#/'], ['profile', '#/profile'], ['experience', '#/experience'], ['archive', '#/archive'], ['settings', '#/settings'], ['draft', '#/draft']]) {
    await dash.goto(dashboardUrl + hash);
    await dash.waitForTimeout(150);
    await dash.screenshot({ path: join(out, `dash-${name}.png`) });
  }
  await dash.setViewportSize({ width: 390, height: 800 });
  for (const h of ['#/', '#/profile', '#/settings']) {
    await dash.goto(dashboardUrl + h);
    assert.ok(await dash.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${h}`);
  }
  await dash.goto(`${dashboardUrl}#/`);
  await dash.screenshot({ path: join(out, 'dash-mobile.png') });
});
await step('no page errors', async () => assert.deepEqual(problems.filter((x) => !/favicon|ERR_FAILED/.test(x)), []));
await ctx.close();
server.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
