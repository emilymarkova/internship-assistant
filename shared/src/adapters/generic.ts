import type { ATSFieldKind, ATSType, FillOutcome, JobPosting } from '../types';
import { chooseFromCombobox } from '../dom/combobox';
import { setContentEditable, setNativeValue, setSelectValue, sleep } from '../dom/events';
import { blockText, firstText, groupLabel, isRequired, labelFor, labelText, visible } from '../dom/read';
import { safeClick } from '../dom/safe-click';
import { matchOption } from '../matching/options';
import { collapse, norm } from '../util/text';
import type { ATSAdapter, FieldHandle } from './types';

const CONTROLS = 'input, textarea, select, [contenteditable="true"], [role="combobox"]:not(input), button[aria-haspopup="listbox"], [role="radiogroup"]';
const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'password', 'search', 'range', 'color']);
const PLACEHOLDER_VALUE = /^(select( one| an option)?|choose( one)?|please select|search|--*)\W*$/i;

export const cleanValue = (v: string | null | undefined) => {
  const t = (v ?? '').trim();
  return PLACEHOLDER_VALUE.test(t) ? '' : t;
};

/** Heuristic adapter for any form. The ATS-specific adapters extend it. */
export class GenericAdapter implements ATSAdapter {
  readonly id: ATSType = 'generic';

  matches(_doc: Document, _url: URL): boolean {
    return true;
  }

  async parseJob(doc: Document, url: URL): Promise<JobPosting> {
    const ld = jobFromJsonLd(doc);
    const meta = (p: string) => collapse(doc.querySelector(`meta[property="${p}"], meta[name="${p}"]`)?.getAttribute('content'));
    const title = ld?.title || firstText(doc, '[class*="job-title" i]', '[data-qa*="title" i]', 'h1') || meta('og:title') || doc.title;
    const at = /(?:\bat|@)\s+([^|–-]{2,60})/i.exec(doc.title)?.[1];
    return {
      title: collapse(title),
      company: ld?.company || meta('og:site_name') || collapse(at) || '',
      description: ld?.description || blockText(doc.querySelector('[class*="job-description" i], [id*="job-description" i], [class*="jobDescription" i], [data-qa="job-description"], article, main')),
      url: url.href,
    };
  }

  scan(doc: Document): FieldHandle[] {
    return this.finish(this.collect(doc));
  }

  /** Walk one root (and its open shadow roots) and turn controls into handles. */
  protected collect(root: ParentNode, claimed = new Set<Element>()): FieldHandle[] {
    const out: FieldHandle[] = [];
    for (const el of root.querySelectorAll<HTMLElement>(`${CONTROLS}, *`)) {
      if (el.shadowRoot) out.push(...this.collect(el.shadowRoot, claimed));
      if (claimed.has(el) || !el.matches(CONTROLS)) continue;
      const h = this.toHandle(el, root, claimed);
      if (h) out.push(h);
    }
    return out;
  }

  protected toHandle(el: HTMLElement, root: ParentNode, claimed: Set<Element>): FieldHandle | null {
    claimed.add(el);
    const tag = el.tagName;
    const type = tag === 'INPUT' ? (el as HTMLInputElement).type : '';
    if (SKIP_TYPES.has(type) || (el as HTMLInputElement).disabled || el.getAttribute('aria-hidden') === 'true') return null;
    if (/captcha/i.test(`${el.id} ${el.getAttribute('name') ?? ''}`)) return null;
    const isToggle = type === 'radio' || type === 'checkbox';
    // File inputs and styled toggles are routinely hidden behind a visible label or drop zone.
    if (!visible(type === 'file' || isToggle ? el.parentElement ?? el : el)) return null;
    if (el.getAttribute('role') === 'combobox' || el.getAttribute('aria-haspopup') === 'listbox') return this.comboHandle(el);
    if (isHoneypot(el) && !isToggle && type !== 'file') return null;

    if (el.getAttribute('role') === 'radiogroup' && !el.querySelector('input[type="radio"]')) {
      const radios = [...el.querySelectorAll<HTMLElement>('[role="radio"]')];
      if (!radios.length) return null;
      const label = groupLabel(radios[0]!);
      return this.make(el, 'radio', label, {
        options: radios.map((r) => ({ label: labelText(r) || labelFor(r), el: r })),
        currentValue: labelText(radios.find((r) => r.getAttribute('aria-checked') === 'true')), box: el,
      });
    }
    if (el.getAttribute('role') === 'radiogroup') return null; // Native radios inside are handled one by one.

    if (isToggle) {
      const name = el.getAttribute('name');
      const box = el.closest('fieldset, [role="group"], [role="radiogroup"]');
      const same = (name ? [...root.querySelectorAll<HTMLInputElement>(`input[type="${type}"][name="${CSS.escape(name)}"]`)]
        : box ? [...box.querySelectorAll<HTMLInputElement>(`input[type="${type}"]`)] : [el as HTMLInputElement]);
      same.forEach((s) => claimed.add(s));
      if (type === 'checkbox' && same.length === 1) {
        return this.make(el, 'checkbox', labelFor(el), { currentValue: (el as HTMLInputElement).checked ? 'Yes' : '', box: (el.closest('label') as HTMLElement) ?? el.parentElement! });
      }
      const options = same.map((s) => ({ label: labelFor(s), el: s as HTMLElement }));
      return this.make(el, type === 'radio' ? 'radio' : 'checkbox-group', groupLabel(el), {
        options, currentValue: same.filter((s) => s.checked).map(labelFor).join(', '),
        box: (box as HTMLElement) ?? commonParent(same) ?? el,
      });
    }

    if (tag === 'SELECT') {
      const s = el as HTMLSelectElement;
      const opts = [...s.options];
      return this.make(el, s.multiple ? 'multiselect' : 'select', labelFor(el), {
        options: opts.map((o) => ({ label: collapse(o.textContent), el: o as unknown as HTMLElement })),
        currentValue: s.value === '' ? '' : cleanValue([...s.selectedOptions].map((o) => collapse(o.textContent)).join(', ')),
      });
    }
    if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') {
      return this.make(el, 'textarea', labelFor(el), { currentValue: el.textContent?.trim() ?? '' });
    }
    const kind: ATSFieldKind = tag === 'TEXTAREA' ? 'textarea' : type === 'file' ? 'file'
      : ['email', 'tel', 'url', 'number'].includes(type) ? (type as ATSFieldKind) : ['date', 'month'].includes(type) ? 'date' : 'text';
    return this.make(el, kind, labelFor(el), { currentValue: type === 'file' ? [...((el as HTMLInputElement).files ?? [])].map((f) => f.name).join(', ') : (el as HTMLInputElement).value });
  }

  protected comboHandle(el: HTMLElement): FieldHandle | null {
    const box = (el.closest('.select__control, .select__container, [class*="select__control"]') as HTMLElement) ?? el;
    const multi = el.getAttribute('aria-multiselectable') === 'true' || !!box.querySelector('[class*="multi-value"], [class*="value-container--is-multi"]');
    return this.make(el, multi ? 'multiselect' : 'combobox', labelFor(el), { currentValue: this.readCombo(el), box });
  }

  protected readCombo(el: HTMLElement): string {
    const control = el.closest('[class*="select__control"]');
    if (control) return cleanValue(collapse(control.querySelector('[class*="single-value"]')?.textContent));
    return cleanValue(el.tagName === 'INPUT' ? (el as HTMLInputElement).value : collapse(el.textContent));
  }

  protected make(el: HTMLElement, kind: ATSFieldKind, label: string, extra: {
    options?: FieldHandle['options']; currentValue?: string; box?: HTMLElement; parts?: FieldHandle['parts']; required?: boolean;
  } = {}): FieldHandle {
    const ac = el.getAttribute('autocomplete');
    const max = (el as HTMLInputElement).maxLength;
    const hints = [el.getAttribute('data-automation-id'), el.id, el.getAttribute('name'), el.getAttribute('placeholder')]
      .filter((x): x is string => !!x);
    if (ac && !/^(on|off|new-password)$/.test(ac)) hints.push(`autocomplete:${ac}`);
    return {
      el, box: extra.box ?? el, options: extra.options, parts: extra.parts,
      field: {
        id: '', label, kind, hints, required: extra.required ?? isRequired(el), currentValue: extra.currentValue ?? '',
        options: extra.options?.map((o) => o.label).filter((o) => cleanValue(o) !== ''), maxLength: max > 0 ? max : undefined,
      },
    };
  }

  /** Assign ids that survive a re-render, so results still line up after React replaces nodes. */
  protected finish(handles: FieldHandle[]): FieldHandle[] {
    const seen = new Map<string, number>();
    for (const h of handles) {
      const f = h.field;
      const base = `${f.section ? `${f.section.kind}${f.section.index}:` : ''}${f.hints.find((x) => !x.startsWith('autocomplete:')) ?? ''}:${norm(f.label).slice(0, 60)}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      f.id = n ? `${base}#${n}` : base;
    }
    return handles;
  }

  async fill(h: FieldHandle, values: string[]): Promise<FillOutcome> {
    const { el, field } = h;
    const want = values[0] ?? '';
    const noMatch = (): FillOutcome => ({ ok: false, value: field.currentValue, reason: `No option clearly matches "${want}"` });
    switch (field.kind) {
      case 'file':
        return { ok: false, value: '', reason: 'Upload the file yourself' };
      case 'checkbox-group':
      case 'multiselect':
        return { ok: false, value: field.currentValue, reason: 'Multi-select: pick the options on the page' };
      case 'select': {
        const s = el as HTMLSelectElement;
        const i = matchOption([...s.options].map((o) => o.textContent ?? ''), values);
        if (i < 0) return noMatch();
        setSelectValue(s, i);
        await sleep(0);
        return s.selectedIndex === i ? { ok: true, value: collapse(s.options[i]!.textContent) } : { ok: false, value: '', reason: 'The page reset this dropdown' };
      }
      case 'combobox': {
        const control = el.closest<HTMLElement>('[class*="select__control"]');
        const input = el.tagName === 'INPUT' ? (el as HTMLInputElement) : undefined;
        return chooseFromCombobox({ opener: control?.matches('.select__control') ? control : el, input, read: () => this.readCombo(el) }, values);
      }
      case 'radio': {
        const i = matchOption(h.options!.map((o) => o.label), values);
        if (i < 0) return noMatch();
        const o = h.options![i]!;
        const on = () => (o.el as HTMLInputElement).checked || o.el.getAttribute('aria-checked') === 'true';
        if (!on()) safeClick(o.el, 'toggle');
        await sleep(0);
        return on() ? { ok: true, value: o.label } : { ok: false, value: '', reason: 'The page did not keep this choice' };
      }
      case 'checkbox': {
        const c = el as HTMLInputElement;
        const on = /^(yes|true|1)$/i.test(want);
        if (c.checked !== on) safeClick(c, 'toggle');
        await sleep(0);
        return { ok: c.checked === on, value: c.checked ? 'Yes' : '' };
      }
      default:
        return this.fillText(h, values);
    }
  }

  protected async fillText(h: FieldHandle, values: string[]): Promise<FillOutcome> {
    const el = h.el as HTMLInputElement;
    let value = values[0] ?? '';
    if (h.field.maxLength && value.length > h.field.maxLength) {
      return { ok: false, value: h.field.currentValue, reason: `Too long: ${value.length} of ${h.field.maxLength} characters` };
    }
    if (el.type === 'month') value = values.find((v) => /^\d{4}-\d{2}$/.test(v)) ?? value;
    if (el.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false, value: el.value, reason: `Needs an exact day (${value})` };
    if (h.el.getAttribute('contenteditable') === 'true') setContentEditable(h.el, value);
    else setNativeValue(el, value);
    await sleep(0);
    const now = h.el.getAttribute('contenteditable') === 'true' ? h.el.textContent ?? '' : el.value;
    // Masks may reformat ("(555) 010-0199"), so compare content rather than punctuation.
    const squash = (s: string) => norm(s).replace(/ /g, '');
    const ok = value === '' ? now === '' : now !== '' && (squash(now) === squash(value) || (h.field.kind === 'tel' && squash(value).endsWith(squash(now))));
    return ok ? { ok, value: now } : { ok, value: now, reason: 'The page rejected or changed this value' };
  }
}

function commonParent(els: Element[]): HTMLElement | null {
  let p = els[0]?.parentElement ?? null;
  while (p && !els.every((e) => p!.contains(e))) p = p.parentElement;
  return p;
}

/** Fields people cannot see but bots fill in. */
function isHoneypot(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const laidOut = r.width > 0 || r.height > 0;
  const scrollX = el.ownerDocument.defaultView?.scrollX ?? 0;
  return laidOut && (r.right + scrollX <= 0 || r.width <= 2 || r.height <= 2);
}

function jobFromJsonLd(doc: Document): { title: string; company: string; description: string } | null {
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.textContent ?? '');
      const nodes = [data, ...(Array.isArray(data) ? data : []), ...(data['@graph'] ?? [])];
      const job = nodes.find((n) => n?.['@type'] === 'JobPosting');
      if (job) {
        return { title: collapse(job.title), company: collapse(job.hiringOrganization?.name), description: htmlToText(String(job.description ?? '')) };
      }
    } catch { /* malformed JSON-LD is common */ }
  }
  return null;
}

/** Parsed with DOMParser, so scripts never run and images never load. */
export function htmlToText(html: string): string {
  const parse = (s: string) => new DOMParser().parseFromString(s, 'text/html').body;
  const body = parse(html);
  // Some feeds double-escape the markup.
  return blockText(!body.children.length && /<\w+/.test(body.textContent ?? '') ? parse(body.textContent!) : body);
}
