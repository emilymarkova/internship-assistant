import type { FillOutcome } from '../types';
import { matchOption } from '../matching/options';
import { collapse } from '../util/text';
import { blurField, focusField, pressKey, sleep, typeInto, waitFor } from './events';
import { visible } from './read';
import { safeClick } from './safe-click';

const OPTION = '[role="option"], [data-automation-id="promptOption"], [data-automation-id="promptLeafNode"]';

export interface ComboboxConfig {
  /** Element that opens the list (button, or the react-select control). */
  opener: HTMLElement;
  /** Search input, when the list can be filtered. */
  input?: HTMLInputElement;
  /** Workday prompts only search after Enter. */
  enterToSearch?: boolean;
  /** Read the selection back once chosen. */
  read: () => string;
}

/** Options belonging to this control: via aria-controls when present, else whatever list is open. */
function openOptions(cfg: ComboboxConfig, before: Set<Element>): HTMLElement[] {
  const doc = cfg.opener.ownerDocument;
  const id = [cfg.input, cfg.opener].map((e) => e?.getAttribute('aria-controls') || e?.getAttribute('aria-owns')).find(Boolean);
  const own = id ? doc.getElementById(id) : null;
  const found = [...(own ?? doc).querySelectorAll<HTMLElement>(OPTION)].filter(visible);
  // Without a link to our list, ignore options that were on the page before we opened it.
  const mine = own ? found : found.filter((o) => !before.has(o));
  // Workday nests promptLeafNode inside promptOption; keep the outermost of each.
  return mine.filter((o) => !mine.some((p) => p !== o && p.contains(o)));
}

const optionText = (o: Element) => collapse(o.getAttribute('data-automation-label') || o.textContent);

/** Wait until options exist and have stopped changing, so async results are complete before we choose. */
async function settledOptions(get: () => HTMLElement[], timeout: number): Promise<HTMLElement[]> {
  let last = '';
  const r = await waitFor(() => {
    const o = get();
    const sig = o.map(optionText).join('|');
    const stable = sig !== '' && sig === last && !/^(loading|searching)/i.test(sig);
    last = sig;
    return stable ? o : null;
  }, timeout, 80);
  return r ?? [];
}

/**
 * Open a custom ARIA dropdown, find the option matching `candidates`, choose it, verify.
 * Tries the list as opened first, then searches for each candidate.
 */
export async function chooseFromCombobox(cfg: ComboboxConfig, candidates: string[]): Promise<FillOutcome> {
  const doc = cfg.opener.ownerDocument;
  const target = cfg.input ?? cfg.opener;
  const before = new Set<Element>([...doc.querySelectorAll(OPTION)].filter(visible));
  const get = () => openOptions(cfg, before);

  const pick = async (opts: HTMLElement[]): Promise<FillOutcome | null> => {
    const i = matchOption(opts.map(optionText), candidates);
    if (i < 0) return null;
    const text = optionText(opts[i]!);
    safeClick(opts[i]!, 'choose-option');
    const value = await waitFor(() => { const v = cfg.read(); return v && matchOption([v], [text, ...candidates]) >= 0 ? v : null; }, 1500);
    return value ? { ok: true, value } : { ok: false, value: cfg.read(), reason: `Chose "${text}" but the page did not keep it` };
  };

  focusField(target);
  // React applies the focus state in a microtask. A mousedown before that makes react-select
  // wait for a focus event that has already happened, and it never opens.
  await sleep(0);
  safeClick(cfg.opener, 'open-dropdown');
  let opts = await settledOptions(get, cfg.input ? 700 : 2000);
  let done = await pick(opts);
  if (!done && cfg.input) {
    for (const c of candidates.slice(0, 3)) {
      typeInto(cfg.input, c);
      if (cfg.enterToSearch) { await sleep(150); pressKey(cfg.input, 'Enter'); }
      await sleep(250);
      // A prompt with a single hit may auto-select it.
      const auto = cfg.read();
      if (auto && matchOption([auto], candidates) >= 0) { done = { ok: true, value: auto }; break; }
      opts = await settledOptions(get, 3000);
      done = await pick(opts);
      if (done) break;
    }
    if (!done) typeInto(cfg.input, '');
  }
  if (!done?.ok) pressKey(target, 'Escape');
  blurField(target);
  return done ?? { ok: false, value: cfg.read(), reason: `No option clearly matches "${candidates[0]}"` };
}
