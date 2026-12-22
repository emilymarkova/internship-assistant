/**
 * HARD SAFETY RULE: the assistant never submits an application and never advances a wizard.
 *
 * Every synthetic click in this repo goes through `safeClick`, which works from an
 * allowlist of what each intent may touch. `shared/test/safety.test.ts` fails the build
 * if any other source file clicks or submits directly. `withSubmitGuard` is the backstop:
 * it cancels any submit event the page fires while we are writing values.
 */
export type ClickIntent = 'open-dropdown' | 'choose-option' | 'toggle' | 'add-row';

export class BlockedClickError extends Error {}

const NAV_IDS = /(submit|next|continue|back|save|apply|footer|navigation)/i;
const NAV_TEXT = /\b(submit|apply|send|finish|next|continue|save|review|sign)\b/i;

const automationId = (el: Element) => el.getAttribute('data-automation-id') ?? '';

function isSubmitControl(el: Element): boolean {
  const ctl = el.closest('button, input, a[href]');
  if (!ctl) return false;
  if (ctl.tagName === 'A') return true;
  const type = (ctl as HTMLButtonElement | HTMLInputElement).type;
  // A <button> with no type attribute inside a form *is* a submit button.
  if (type === 'image' || (type === 'submit' && (ctl.tagName === 'INPUT' || ctl.hasAttribute('type') || !!(ctl as HTMLButtonElement).form))) return true;
  return NAV_IDS.test(automationId(ctl)) && !/^(add|formField)/i.test(automationId(ctl));
}

function allowed(el: Element, intent: ClickIntent): boolean {
  if (isSubmitControl(el)) return false;
  const role = el.getAttribute('role') ?? '';
  switch (intent) {
    case 'choose-option':
      return role === 'option' || /^prompt(Option|LeafNode)$/.test(automationId(el)) || !!el.closest('[role="option"]');
    case 'open-dropdown':
      return role === 'combobox' || el.getAttribute('aria-haspopup') === 'listbox'
        || el.matches('.select__control, [data-automation-id="multiselectInputContainer"], [data-automation-id="multiselectInputContainer"] input');
    case 'toggle':
      return (el.tagName === 'INPUT' && ['radio', 'checkbox'].includes((el as HTMLInputElement).type)) || role === 'radio' || role === 'checkbox';
    case 'add-row': {
      const text = (el.textContent ?? '').trim();
      return el.tagName === 'BUTTON' && (/^add$|^add-button$/i.test(automationId(el)) || /^add( another)?$/i.test(text)) && !NAV_TEXT.test(text);
    }
  }
}

export function safeClick(el: Element, intent: ClickIntent): void {
  if (!allowed(el, intent)) {
    throw new BlockedClickError(`Blocked a "${intent}" click on <${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 40)}"`);
  }
  const init = { bubbles: true, cancelable: true, button: 0 };
  el.dispatchEvent(new MouseEvent('mousedown', init));
  el.dispatchEvent(new MouseEvent('mouseup', init));
  (el as HTMLElement).click();
}

/** Cancel any form submission that happens while `fn` runs. */
export async function withSubmitGuard<T>(doc: Document, fn: () => Promise<T>): Promise<T> {
  const block = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const target = doc.defaultView ?? doc;
  target.addEventListener('submit', block, true);
  try {
    return await fn();
  } finally {
    target.removeEventListener('submit', block, true);
  }
}
