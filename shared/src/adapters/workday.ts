import type { ATSType, FillOutcome, JobPosting, ScanResult, SectionKind } from '../types';
import { chooseFromCombobox } from '../dom/combobox';
import { setNativeValue, sleep, waitFor } from '../dom/events';
import { blockText, firstText, labelText, visible } from '../dom/read';
import { safeClick } from '../dom/safe-click';
import { collapse } from '../util/text';
import { cleanValue, GenericAdapter, htmlToText } from './generic';
import type { FieldHandle } from './types';

const aid = (id: string) => `[data-automation-id="${id}"]`;

/**
 * Workday has renamed these over time and tenants upgrade at different speeds, so each
 * entry lists the current markup first and the older markup after it.
 */
const SECTIONS: Record<SectionKind, { section: string; row: string }> = {
  work: {
    section: `[aria-labelledby="Work-Experience-section"], ${aid('workExperienceSection')}`,
    row: '[role="group"][aria-labelledby^="Work-Experience-"][aria-labelledby$="-panel"], [data-automation-id^="workExperience-"]',
  },
  education: {
    section: `[aria-labelledby="Education-section"], ${aid('educationSection')}`,
    row: '[role="group"][aria-labelledby^="Education-"][aria-labelledby$="-panel"], [data-automation-id^="education-"]',
  },
  website: {
    section: `[aria-labelledby="Websites-section"], ${aid('websiteSection')}`,
    row: '[role="group"][aria-labelledby^="Websites-"][aria-labelledby$="-panel"], [data-automation-id^="websitePanelSet-"]',
  },
};
const KINDS = Object.keys(SECTIONS) as SectionKind[];
const PROMPT = `${aid('multiselectInputContainer')}, ${aid('multiSelectContainer')}`;

export class WorkdayAdapter extends GenericAdapter {
  override readonly id: ATSType = 'workday';

  override matches(_doc: Document, url: URL): boolean {
    return /\.(myworkdayjobs|myworkdaysite)\.com$/.test(url.hostname);
  }

  override async parseJob(doc: Document, url: URL): Promise<JobPosting> {
    const job: JobPosting = {
      title: firstText(doc, aid('jobPostingHeader'), `${aid('jobPostingPage')} h2`),
      company: '',
      description: blockText(doc.querySelector(aid('jobPostingDescription'))),
      url: url.href,
    };
    // Application steps don't show the posting. The tenant's own public JSON does.
    const api = workdayApiUrl(url);
    if (api) {
      try {
        const r = await fetch(api, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
        if (r.ok) {
          const j = await r.json();
          job.title ||= collapse(j.jobPostingInfo?.title);
          job.description ||= htmlToText(j.jobPostingInfo?.jobDescription ?? '');
          job.company ||= collapse(j.hiringOrganization?.name);
        }
      } catch { /* The side panel lets you paste the description instead. */ }
    }
    job.title ||= firstText(doc, 'h3', 'h1');
    job.company ||= url.hostname.split('.')[0]!;
    return job;
  }

  step(doc: Document): string | undefined {
    const active = doc.querySelector(aid('progressBarActiveStep'));
    if (!active) return undefined;
    // Announces "current step 2 of 6" followed by the step's name.
    return collapse(labelText(active).replace(/^current step\s*/i, 'Step ').replace(/(step \d+ of \d+)\s*/i, '$1: '));
  }

  sections(doc: Document): ScanResult['sections'] {
    const out: ScanResult['sections'] = {};
    for (const k of KINDS) if (doc.querySelector(SECTIONS[k].section)) out[k] = this.rows(doc, k).length;
    return out;
  }

  private rows(doc: Document, k: SectionKind): Element[] {
    return [...doc.querySelectorAll(SECTIONS[k].row)].filter(visible);
  }

  async ensureRows(doc: Document, kind: SectionKind, count: number): Promise<number> {
    let n = this.rows(doc, kind).length;
    while (n < count) {
      const section = doc.querySelector(SECTIONS[kind].section);
      const add = [...(section?.querySelectorAll<HTMLElement>(`${aid('add-button')}, ${aid('Add')}, button`) ?? [])]
        .find((b) => visible(b) && /^add( another)?$/i.test(collapse(b.textContent)));
      if (!add) break;
      safeClick(add, 'add-row');
      const grew = await waitFor(() => this.rows(doc, kind).length > n, 3000);
      if (!grew) break;
      n = this.rows(doc, kind).length;
      await sleep(150);
    }
    return n;
  }

  override scan(doc: Document): FieldHandle[] {
    const claimed = new Set<Element>();
    const out: FieldHandle[] = [];
    // Never read or fill the sign-in / create-account form.
    if (doc.querySelector(`${aid('signInContent')}, ${aid('createAccountSubmitButton')}, ${aid('signInSubmitButton')}`)) return [];

    for (const box of doc.querySelectorAll<HTMLElement>('[data-automation-id^="formField-"]')) {
      if (!visible(box) || box.querySelector('[data-automation-id^="formField-"]')) continue;
      const h = this.fromFormField(box, claimed);
      if (h) out.push(h);
      box.querySelectorAll('*').forEach((e) => claimed.add(e));
    }
    // Older tenants put controls outside formField wrappers.
    const main = doc.querySelector(`${aid('applyFlowPage')}, ${aid('jobApplicationPage')}, main, [role="main"]`) ?? doc.body;
    for (const h of this.collect(main, claimed)) {
      if (h.field.kind === 'file') h.field.label = fileLabel(h.el) || h.field.label;
      out.push(h);
    }

    const rows = KINDS.map((k) => [k, this.rows(doc, k)] as const);
    for (const h of out) {
      for (const [kind, els] of rows) {
        const index = els.findIndex((r) => r.contains(h.el));
        if (index >= 0) h.field.section = { kind, index };
      }
    }
    out.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return this.finish(out);
  }

  private fromFormField(box: HTMLElement, claimed: Set<Element>): FieldHandle | null {
    const labelEl = box.querySelector('legend, label');
    const required = /\*/.test(labelEl?.textContent ?? '') || !!box.querySelector('[aria-required="true"], [required]');
    const label = labelText(labelEl);
    const tag = (h: FieldHandle | null) => {
      if (!h) return null;
      if (label && !['checkbox'].includes(h.field.kind)) h.field.label = label;
      h.field.hints.unshift(box.getAttribute('data-automation-id')!.replace(/^formField-/, ''));
      h.field.required = required;
      h.box = box;
      return h;
    };

    const year = box.querySelector<HTMLInputElement>(aid('dateSectionYear-input'));
    if (year) {
      const month = box.querySelector<HTMLInputElement>(aid('dateSectionMonth-input')) ?? undefined;
      const day = box.querySelector<HTMLInputElement>(aid('dateSectionDay-input')) ?? undefined;
      const currentValue = year.value ? [month?.value, year.value].filter(Boolean).join('/') : '';
      return tag(this.make(year, 'date', label, { parts: { month, day, year }, currentValue }));
    }
    const prompt = box.querySelector<HTMLElement>(PROMPT);
    const input = prompt?.querySelector<HTMLInputElement>('input');
    if (prompt && input) return tag(this.make(input, 'multiselect', label, { currentValue: readPrompt(prompt) }));

    const button = box.querySelector<HTMLElement>('button[aria-haspopup="listbox"]');
    if (button) return tag(this.make(button, 'combobox', label, { currentValue: cleanValue(collapse(button.textContent)) }));

    const plain = box.querySelector<HTMLElement>('input, textarea, select, [contenteditable="true"]');
    return plain ? tag(this.toHandle(plain, box, claimed)) : null;
  }

  override async fill(h: FieldHandle, values: string[]): Promise<FillOutcome> {
    if (h.parts) return this.fillDate(h, values);
    const prompt = h.el.closest<HTMLElement>(PROMPT);
    if (prompt) {
      const read = () => readPrompt(prompt);
      return chooseFromCombobox({ opener: h.el, input: h.el as HTMLInputElement, enterToSearch: true, read }, values);
    }
    return super.fill(h, values);
  }

  private async fillDate(h: FieldHandle, values: string[]): Promise<FillOutcome> {
    const { month, day, year } = h.parts!;
    const m = values.map((v) => /^(\d{2})\/(\d{4})$/.exec(v)).find(Boolean) ?? values.map((v) => /^()(\d{4})$/.exec(v)).find(Boolean);
    if (!m) return { ok: false, value: '', reason: 'Enter this date as MM/YYYY' };
    if (day) return { ok: false, value: '', reason: `Needs an exact day (${values[0]})` };
    if (month) {
      if (!m[1]) return { ok: false, value: '', reason: 'Needs a month as well as a year' };
      setNativeValue(month, m[1]);
    }
    setNativeValue(year!, m[2]!);
    await sleep(50);
    const ok = year!.value === m[2] && (!month || Number(month.value) === Number(m[1]));
    return { ok, value: [month?.value, year!.value].filter(Boolean).join('/'), reason: ok ? undefined : 'The page did not accept this date' };
  }
}

const readPrompt = (prompt: Element) =>
  [...(prompt.closest('[data-automation-id^="formField-"]') ?? prompt).querySelectorAll(aid('selectedItem'))].map((x) => collapse(x.textContent)).join(', ');

function fileLabel(el: Element): string {
  const g = el.closest('[role="group"], section, [data-automation-id$="Section"]');
  return labelText(g?.querySelector('h2, h3, h4, legend, label'));
}

/** https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/City/Title_R1/apply -> /wday/cxs/acme/Careers/job/City/Title_R1 */
export function workdayApiUrl(url: URL): string | null {
  const parts = url.pathname.split('/').filter(Boolean);
  if (/^[a-z]{2}(-[A-Z]{2})?$/.test(parts[0] ?? '')) parts.shift();
  const j = parts.findIndex((p) => p === 'job' || p === 'details');
  if (j < 1 || !url.hostname.endsWith('.myworkdayjobs.com')) return null;
  const end = parts.indexOf('apply');
  return `${url.origin}/wday/cxs/${url.hostname.split('.')[0]}/${parts[j - 1]}/job/${parts.slice(j + 1, end < 0 ? undefined : end).join('/')}`;
}
