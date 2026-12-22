import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BlockedClickError, safeClick, withSubmitGuard, type ClickIntent } from '../src';

const INTENTS: ClickIntent[] = ['open-dropdown', 'choose-option', 'toggle', 'add-row'];
const html = (s: string) => { document.body.innerHTML = s; return document.body.querySelector('[data-t]')!; };

describe('never submits', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it.each([
    '<form><button data-t>Submit application</button></form>',
    '<form><button data-t aria-haspopup="listbox">Pick</button></form>',
    '<button data-t type="submit" role="option">Yes</button>',
    '<input data-t type="submit" value="Apply">',
    '<button data-t type="button">Submit</button>',
    '<button data-t type="button" data-automation-id="bottom-navigation-next-button">Next</button>',
    '<button data-t type="button" data-automation-id="pageFooterNextButton" aria-haspopup="listbox">Save and Continue</button>',
    '<a data-t role="button" href="/apply">Apply</a>',
    '<button type="submit"><span data-t role="option">Send</span></button>',
    '<button data-t type="button">Add and submit</button>',
  ])('blocks %s', (s) => {
    const el = html(s);
    const spy = vi.fn((e: Event) => e.preventDefault());
    document.body.addEventListener('click', spy);
    for (const i of INTENTS) expect(() => safeClick(el, i)).toThrow(BlockedClickError);
    expect(spy).not.toHaveBeenCalled();
    document.body.removeEventListener('click', spy);
  });

  it('allows each intent on its own target only', () => {
    expect(() => safeClick(html('<button data-t type="button" aria-haspopup="listbox">Select One</button>'), 'open-dropdown')).not.toThrow();
    expect(() => safeClick(html('<li data-t role="option">Yes</li>'), 'choose-option')).not.toThrow();
    expect(() => safeClick(html('<form><input data-t type="checkbox"></form>'), 'toggle')).not.toThrow();
    expect(() => safeClick(html('<button data-t type="button" data-automation-id="add-button">Add Another</button>'), 'add-row')).not.toThrow();
    expect(() => safeClick(html('<li data-t role="option">Yes</li>'), 'add-row')).toThrow();
  });

  it('cancels submit events while filling, and only then', async () => {
    document.body.innerHTML = '<form></form>';
    const submit = () => document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const page = vi.fn();
    document.querySelector('form')!.addEventListener('submit', page);
    await withSubmitGuard(document, async () => { expect(submit()).toBe(false); });
    expect(page).not.toHaveBeenCalled();
    submit();
    expect(page).toHaveBeenCalledOnce();
  });

  it('has no other way to click or submit in page-facing code', () => {
    const root = join(import.meta.dirname, '../..');
    const files = ['shared/src', 'extension/src'].flatMap((d) =>
      readdirSync(join(root, d), { recursive: true, encoding: 'utf8' }).filter((x) => /\.tsx?$/.test(x)).map((x) => join(root, d, x)));
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      if (file.endsWith('safe-click.ts')) continue;
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/\.click\(|\.submit\(|requestSubmit|['"]mousedown['"]|new (Mouse|Pointer|Submit)Event/);
    }
  });
});
