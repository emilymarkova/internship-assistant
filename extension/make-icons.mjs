// Regenerates public/icon-*.png. Needs Playwright: node make-icons.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#24478f"/><path d="M7 11a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" fill="#fff"/><path d="m12 17.5 2.7 2.7 5.3-5.2" fill="none" stroke="#24478f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const b = await chromium.launch();
for (const s of [16, 48, 128]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>body{margin:0}svg{display:block;width:${s}px}</style>${svg}`);
  await p.screenshot({ path: `${import.meta.dirname}/public/icon-${s}.png`, omitBackground: true });
}
await b.close();
