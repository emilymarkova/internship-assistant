import { BlockedClickError, scanPage, withSubmitGuard, type ATSAdapter, type FieldHandle, type FillOutcome } from '@ia/shared';
import type { PageRequest, Reply } from './messages';
import { Overlay } from './overlay';

/** Runs in every accessible frame of the application page, only after the side panel asks for it. */
const flag = globalThis as unknown as { __dossierLoaded?: boolean };
if (!flag.__dossierLoaded) {
  flag.__dossierLoaded = true;

  let adapter: ATSAdapter | null = null;
  let handles = new Map<string, FieldHandle>();
  let overlay: Overlay | null = null;

  const index = (hs: FieldHandle[]) => { handles = new Map(hs.map((h) => [h.field.id, h])); };

  /** The page may have re-rendered since the scan; field ids are stable, so look it up again. */
  const live = (id: string): FieldHandle | undefined => {
    const h = handles.get(id);
    if (h?.el.isConnected || !adapter) return h;
    index(adapter.scan(document));
    return handles.get(id);
  };

  const fillOne = async (id: string, values: string[]): Promise<FillOutcome> => {
    const h = live(id);
    if (!h || !adapter) return { ok: false, value: '', reason: 'This field is no longer on the page' };
    try {
      return await adapter.fill(h, values);
    } catch (e) {
      const reason = e instanceof BlockedClickError ? 'Blocked for safety: this control could submit the form' : 'Could not write to this field';
      if (!(e instanceof BlockedClickError)) console.warn('[Dossier]', id, e);
      return { ok: false, value: '', reason };
    }
  };

  const handle = async (m: PageRequest): Promise<unknown> => {
    switch (m.type) {
      case 'scan': {
        const s = await scanPage(document, new URL(location.href));
        adapter = s.adapter;
        index(s.handles);
        overlay?.clear();
        return s.result;
      }
      case 'fill':
        return withSubmitGuard(document, async () => {
          const out: Record<string, FillOutcome> = {};
          // In order: later fields (state) often depend on earlier ones (country).
          for (const { fieldId, values } of m.items) out[fieldId] = await fillOne(fieldId, values);
          return out;
        });
      case 'mark':
        overlay ??= new Overlay(document);
        for (const { fieldId, status } of m.items) overlay.set(fieldId, status, () => handles.get(fieldId)?.box ?? null);
        return null;
      case 'reveal': {
        const h = live(m.fieldId);
        const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        h?.box.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
        overlay?.flash(m.fieldId);
        return null;
      }
      case 'ensure-rows':
        return withSubmitGuard(document, async () => (await adapter?.ensureRows?.(document, m.kind, m.count)) ?? 0);
    }
  };

  chrome.runtime.onMessage.addListener((m: PageRequest, sender, reply: (r: Reply<unknown>) => void) => {
    if (sender.id !== chrome.runtime.id) return;
    handle(m).then((value) => reply({ ok: true, value }), (e) => reply({ ok: false, error: String(e?.message ?? e) }));
    return true;
  });
}
