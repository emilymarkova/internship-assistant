/**
 * Writing to framework-controlled inputs.
 *
 * React replaces `value` on each input instance to track changes, so `el.value = x`
 * is recorded as "already known" and the following `input` event is ignored. Calling the
 * setter from the element's *prototype* skips that tracker, and the events then reach
 * React, Vue, Angular and plain listeners alike.
 */
type TextControl = HTMLInputElement | HTMLTextAreaElement;

function nativeSet(el: HTMLElement, prop: 'value', value: string): void {
  const view = el.ownerDocument.defaultView!;
  const proto = el.tagName === 'TEXTAREA' ? view.HTMLTextAreaElement.prototype
    : el.tagName === 'SELECT' ? view.HTMLSelectElement.prototype : view.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, prop)!.set!.call(el, value);
}

/**
 * Focus, making sure the page hears about it. While the side panel has keyboard focus the
 * page's document does not, and `el.focus()` then moves activeElement without firing any
 * event, which leaves widgets such as react-select believing they are still closed.
 */
export function focusField(el: HTMLElement): void {
  let heard = false;
  const hear = () => { heard = true; };
  el.addEventListener('focus', hear, { once: true });
  el.focus?.({ preventScroll: true });
  el.removeEventListener('focus', hear);
  if (!heard) {
    el.dispatchEvent(new FocusEvent('focus'));
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  }
}

/** Leave a field. Same caveat as focusField: a page without focus fires nothing by itself. */
export function blurField(el: HTMLElement): void {
  let heard = false;
  const hear = () => { heard = true; };
  el.addEventListener('blur', hear, { once: true });
  el.blur?.();
  el.removeEventListener('blur', hear);
  if (!heard) {
    el.dispatchEvent(new FocusEvent('blur'));
    // React's onBlur listens for the bubbling variant.
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }
}

export function commit(el: HTMLElement): void {
  el.dispatchEvent(new Event('change', { bubbles: true }));
  blurField(el);
}

/** Set the value and fire `input` only: for typing a search query into a combobox. */
export function typeInto(el: TextControl, value: string): void {
  nativeSet(el, 'value', value);
  el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: value }));
}

/** Full edit: native setter, then input, change and blur. */
export function setNativeValue(el: TextControl, value: string): void {
  focusField(el);
  typeInto(el, value);
  commit(el);
}

export function setSelectValue(el: HTMLSelectElement, index: number): void {
  focusField(el);
  nativeSet(el, 'value', el.options[index]!.value);
  // Options may share a value (often ""), in which case only the index identifies them.
  if (el.selectedIndex !== index) el.selectedIndex = index;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  commit(el);
}

export function setContentEditable(el: HTMLElement, value: string): void {
  focusField(el);
  el.textContent = value;
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
  commit(el);
}

export function pressKey(el: HTMLElement, key: 'Enter' | 'Escape'): void {
  const keyCode = key === 'Enter' ? 13 : 27;
  // Synthetic key events never trigger the browser's own implicit form submission.
  for (const type of ['keydown', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key, code: key, keyCode, bubbles: true, cancelable: true } as KeyboardEventInit));
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function waitFor<T>(probe: () => T | null | undefined | false, timeout = 2000, every = 50): Promise<T | null> {
  const end = Date.now() + timeout;
  for (;;) {
    const v = probe();
    if (v) return v;
    if (Date.now() >= end) return null;
    await sleep(every);
  }
}
