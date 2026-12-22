import { collapse } from '../util/text';

export function visible(el: Element): boolean {
  if (!el.isConnected) return false;
  const h = el as HTMLElement;
  if (typeof h.checkVisibility === 'function') return h.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions);
  for (let n: Element | null = el; n; n = n.parentElement) {
    const s = n.ownerDocument.defaultView!.getComputedStyle(n);
    if (s.display === 'none' || s.visibility === 'hidden') return false;
  }
  return true;
}

/** Text a person would read as the label: no nested controls, icons, or required markers. */
export function labelText(el: Element | null | undefined): string {
  if (!el) return '';
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('input, select, textarea, button, svg, script, style, [role="listbox"], [role="alert"], [aria-hidden="true"]').forEach((x) => x.remove());
  return collapse(c.textContent).replace(/\s*(\*|\(required\)|✱)\s*/gi, ' ').trim();
}

const root = (el: Element) => el.getRootNode() as Document | ShadowRoot;

function byIds(el: Element, attr: string): string {
  const ids = (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean);
  return collapse(ids.map((id) => labelText(root(el).getElementById?.(id))).join(' '));
}

/** Label for a single control, following the accessible-name order then falling back to attributes. */
export function labelFor(el: Element): string {
  const linked = byIds(el, 'aria-labelledby');
  if (linked) return linked;
  const labels = (el as HTMLInputElement).labels;
  const direct = labels?.length ? collapse([...labels].map(labelText).join(' ')) : '';
  if (direct) return direct;
  const aria = collapse(el.getAttribute('aria-label'));
  if (aria) return aria.replace(/\s*(\*|\brequired\b)\s*$/i, '');
  const near = nearbyText(el);
  if (near) return near;
  return collapse(el.getAttribute('placeholder')) || collapse(el.getAttribute('name')) || el.id;
}

/** An unlinked <label>/<p>/<span> just before the control, inside a wrapper that holds only this control. */
function nearbyText(el: Element): string {
  let node: Element | null = el;
  for (let up = 0; node && up < 4; up++) {
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) {
      if (s.querySelector('input, select, textarea') || s.matches('input, select, textarea')) return '';
      const t = labelText(s);
      if (t) return t.length <= 400 ? t : '';
    }
    node = node.parentElement;
    if (!node || node.matches('form, fieldset, body')) return '';
  }
  return '';
}

/** Question text for a group of radios or checkboxes. */
export function groupLabel(first: Element): string {
  const g = first.closest('fieldset, [role="radiogroup"], [role="group"]');
  if (g) {
    const t = labelText(g.querySelector('legend')) || byIds(g, 'aria-labelledby') || collapse(g.getAttribute('aria-label'));
    if (t) return t;
  }
  // Walk up to the first ancestor holding the whole group, then look just before it.
  const name = first.getAttribute('name');
  let box: Element | null = first.parentElement;
  const all = name ? root(first).querySelectorAll(`input[name="${CSS.escape(name)}"]`).length : 1;
  while (box && name && box.querySelectorAll(`input[name="${CSS.escape(name)}"]`).length < all) box = box.parentElement;
  for (let up = 0; box && up < 4; up++) {
    // Prefer a heading inside the box that precedes the first option.
    const own = [...box.children].find((c) => !c.querySelector('input') && !c.matches('input, label:has(input)') && labelText(c));
    if (own && own.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) return labelText(own);
    const prev = box.previousElementSibling;
    if (prev && !prev.querySelector('input, select, textarea') && labelText(prev)) return labelText(prev);
    box = box.parentElement;
    if (!box || box.matches('form, body')) break;
  }
  return name ?? '';
}

export function isRequired(el: Element): boolean {
  const e = el as HTMLInputElement;
  if (e.required || el.getAttribute('aria-required') === 'true') return true;
  const l = e.labels?.[0] ?? el.closest('fieldset')?.querySelector('legend');
  return !!l && /\*|\(required\)|✱/i.test(l.textContent ?? '');
}

export const firstText = (doc: ParentNode, ...selectors: string[]): string => {
  for (const s of selectors) {
    const t = collapse(doc.querySelector(s)?.textContent);
    if (t) return t;
  }
  return '';
};

/** Text with paragraph breaks kept: job descriptions are much easier for a model to use that way. */
export function blockText(el: Element | null): string {
  if (!el) return '';
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('script, style, noscript, form, nav, footer, button, input, select, textarea').forEach((x) => x.remove());
  c.querySelectorAll('br').forEach((x) => x.replaceWith('\n'));
  c.querySelectorAll('li').forEach((x) => x.prepend('- '));
  c.querySelectorAll('p, li, div, h1, h2, h3, h4, h5, ul, ol, section, tr').forEach((x) => x.append('\n'));
  return (c.textContent ?? '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
