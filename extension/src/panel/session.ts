import {
  draftAnswer, jobKey, makeResult, newId, nowIso, planPrefill, suggestResume, workHistory, websites,
  type ApplicationRecord, type ATSField, type ContextRef, type DraftOptions, type JobPosting, type LLMProvider, type PrefillResult, type SectionKind, type VaultSnapshot,
} from '@ia/shared';
import { createLLM } from '@ia/shared/llm';
import { addToArchive, currentVault, load, logApplication, overrideJob, rememberJob } from '../store';
import { NoAccessError, scanTab, send, type PageScan } from './page';

export interface PanelState {
  phase: 'scanning' | 'ready' | 'no-access' | 'error';
  error: string;
  scan: PageScan | null;
  job: JobPosting;
  results: Record<string, PrefillResult>;
  vault: VaultSnapshot | null;
  busy: 'prefill' | 'rows' | null;
  drafting: ReadonlySet<string>;
  application: ApplicationRecord | null;
  /** Rows the profile could fill beyond those on the page. */
  missingRows: { kind: SectionKind; have: number; want: number }[];
}

const MAX_ROWS = 4;
const noJob: JobPosting = { title: '', company: '', description: '', url: '' };

/** All panel behavior, independent of React. One instance per side panel. */
export class Session {
  state: PanelState = { phase: 'scanning', error: '', scan: null, job: noJob, results: {}, vault: null, busy: null, drafting: new Set(), application: null, missingRows: [] };
  private listeners = new Set<() => void>();
  private llm: LLMProvider | null = null;
  private abort = new AbortController();
  /** Serializes page writes: parallel drafts must not interleave focus and dropdowns. */
  private writes: Promise<unknown> = Promise.resolve();
  tabId = 0;

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  snapshot = () => this.state;
  private set(p: Partial<PanelState>) { this.state = { ...this.state, ...p }; this.listeners.forEach((f) => f()); }
  private setResult(r: PrefillResult) { this.set({ results: { ...this.state.results, [r.fieldId]: r } }); }
  field = (id: string): ATSField | undefined => this.state.scan?.fields.find((f) => f.id === id);

  async refreshSettings() {
    this.llm = createLLM((await load()).llm);
    this.set({ vault: await currentVault() });
  }

  async scan(tabId = this.tabId) {
    this.abort.abort();
    const abort = (this.abort = new AbortController());
    this.tabId = tabId;
    this.set({ phase: 'scanning', error: '', scan: null, results: {}, drafting: new Set(), busy: null, missingRows: [] });
    try {
      await this.refreshSettings();
      const scan = await scanTab(tabId);
      if (abort.signal.aborted) return;
      const { job } = await rememberJob(scan.job);
      const vault = this.state.vault!;
      const results = Object.fromEntries(planPrefill(scan.fields, vault).map((r) => [r.fieldId, onPage(r, scan.fields)]));
      const known = vault.applications.find((a) => a.url && jobKey(a.url) === jobKey(job.url)) ?? null;
      if (abort.signal.aborted) return;
      this.set({ phase: 'ready', scan, job, results, application: known, missingRows: missingRows(scan, vault) });
      await this.mark();
    } catch (e) {
      if (abort.signal.aborted) return;
      this.set(e instanceof NoAccessError ? { phase: 'no-access' } : { phase: 'error', error: (e as Error).message });
    }
  }

  private mark(ids = Object.keys(this.state.results)) {
    const { scan, results } = this.state;
    if (!scan) return;
    return send(scan.tabId, scan.frameId, { type: 'mark', items: ids.map((fieldId) => ({ fieldId, status: results[fieldId]!.status })) }).catch(() => {});
  }

  /** Write values, verify them, and downgrade anything that did not stick to "needs input". */
  private write(items: PrefillResult[], signal = this.abort.signal): Promise<void> {
    const job = this.writes.then(async () => {
      const { scan } = this.state;
      if (!scan || signal.aborted || !items.length) return;
      const out = await send(scan.tabId, scan.frameId, { type: 'fill', items: items.map((r) => ({ fieldId: r.fieldId, values: [r.value, ...(r.alternates ?? [])] })) });
      if (signal.aborted) return;
      const results = { ...this.state.results };
      const fields = scan.fields.map((f) => (out[f.id]?.ok ? { ...f, currentValue: out[f.id]!.value } : f));
      for (const r of items) {
        const o = out[r.fieldId]!;
        results[r.fieldId] = o.ok ? { ...r, applied: true, value: r.draftable ? r.value : o.value || r.value }
          : { ...r, applied: false, status: 'needs-input', reason: o.reason ?? 'Could not fill this field' };
      }
      this.set({ results, scan: { ...scan, fields } });
      await this.mark(items.map((r) => r.fieldId));
    });
    this.writes = job.catch(() => {});
    return job;
  }

  async prefill(overwrite: boolean) {
    const signal = this.abort.signal;
    this.set({ busy: 'prefill' });
    try {
      const todo = () => this.state.scan!.fields.filter((f) => {
        const r = this.state.results[f.id]!;
        return !r.applied && !r.edited && (overwrite || !f.currentValue);
      });
      await this.write(todo().map((f) => this.state.results[f.id]!).filter((r) => r.status === 'exact'), signal);
      if (signal.aborted) return;
      // Answers can reveal follow-up fields. Pick those up once.
      if (await this.absorbNewFields(signal)) await this.write(todo().map((f) => this.state.results[f.id]!).filter((r) => r.status === 'exact'), signal);
      await this.log('Prefilled');

      const queue = todo().filter((f) => this.state.results[f.id]!.draftable && this.state.results[f.id]!.status === 'needs-input').map((f) => f.id);
      const worker = async () => { for (let id = queue.shift(); id && !signal.aborted; id = queue.shift()) await this.draft(id); };
      await Promise.all([worker(), worker(), worker()]);
      if (!signal.aborted) await this.log('Prefilled');
    } catch (e) {
      if (!signal.aborted) this.set({ error: (e as Error).message });
    } finally {
      if (!signal.aborted) this.set({ busy: null });
    }
  }

  private async absorbNewFields(signal: AbortSignal): Promise<boolean> {
    const { scan, results, vault } = this.state;
    const next = await send(scan!.tabId, scan!.frameId, { type: 'scan' });
    if (signal.aborted) return false;
    const fresh = next.fields.filter((f) => !results[f.id]);
    const merged: Record<string, PrefillResult> = {};
    for (const f of next.fields) merged[f.id] = results[f.id] ?? onPage(planPrefill([f], vault!)[0]!, [f]);
    this.set({ scan: { ...scan!, fields: next.fields }, results: merged });
    await this.mark();
    return fresh.length > 0;
  }

  /** Draft (or redraft) one answer and place it on the page. */
  async draft(id: string, o: DraftOptions = {}) {
    const field = this.field(id);
    if (!field) return;
    const signal = this.abort.signal;
    this.set({ drafting: new Set([...this.state.drafting, id]) });
    try {
      const before = this.state.results[id];
      const r = await draftAnswer(field, this.state.job, this.state.vault!, this.llm, { ...o, signal }).catch((e: Error) => ({ ...before!, reason: e.message }));
      if (signal.aborted) return;
      // A failed regeneration must not throw away the draft you had.
      if (r.status === 'needs-input' && !r.value && before?.value) this.setResult({ ...before, reason: r.reason });
      else {
        this.setResult(r);
        await (r.status === 'ai-draft' ? this.write([r], signal) : this.mark([id]));
      }
    } finally {
      if (!signal.aborted) this.set({ drafting: new Set([...this.state.drafting].filter((x) => x !== id)) });
    }
  }

  edit(id: string, value: string) {
    this.setResult({ ...this.state.results[id]!, value, alternates: undefined, edited: true, applied: false, reason: 'Edited by you' });
  }

  /** Write the panel's value to the page. Text you typed yourself counts as confirmed. */
  apply(id: string) {
    const r = this.state.results[id]!;
    const mine = r.status === 'needs-input' && !!r.value;
    return this.write([mine ? { ...r, status: 'exact', reason: 'Entered by you' } : r]);
  }

  async saveToArchive(id: string) {
    const { job, scan, results } = this.state;
    const field = this.field(id)!;
    const known = this.state.vault!.archive.find((q) => q.question === field.label && q.company === job.company && q.role === job.title);
    await addToArchive({
      id: known?.id ?? newId(), question: field.label, answer: results[id]!.value.trim(), company: job.company, role: job.title, jobDescription: job.description,
      jobUrl: job.url, ats: scan!.ats, tags: known?.tags ?? [], createdAt: known?.createdAt ?? nowIso(), updatedAt: nowIso(),
    });
    this.set({ vault: await currentVault() });
  }

  async setJob(patch: Partial<JobPosting>) {
    const job = { ...this.state.job, ...patch };
    this.set({ job });
    await overrideJob(job);
  }

  async addRows() {
    const { scan, missingRows: rows } = this.state;
    if (!scan) return;
    this.set({ busy: 'rows' });
    for (const r of rows) await send(scan.tabId, scan.frameId, { type: 'ensure-rows', kind: r.kind, count: r.want }).catch(() => 0);
    await this.scan();
  }

  reveal = (id: string) => this.state.scan && send(this.state.scan.tabId, this.state.scan.frameId, { type: 'reveal', fieldId: id }).catch(() => {});

  async log(status: 'Prefilled' | 'Reviewed', resumeId = '') {
    const { job, scan, results } = this.state;
    if (!scan) return;
    const used: ContextRef[] = Object.values(results).filter((r) => r.applied).flatMap((r) => r.contextUsed);
    const memory = await rememberJob(job, used);
    const now = new Date();
    const application = await logApplication({
      id: this.state.application?.id ?? newId(), company: job.company, role: job.title, ats: scan.ats, url: job.url, status,
      date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
      resumeId, contextUsed: memory.contextUsed, notes: '', updatedAt: nowIso(),
    });
    this.set({ application, vault: await currentVault() });
  }

  suggestedResume = () => suggestResume(this.state.job, this.state.vault?.resumes ?? []);
}

/** Reflect values that are already on the page. */
function onPage(r: PrefillResult, fields: ATSField[]): PrefillResult {
  const f = fields.find((x) => x.id === r.fieldId)!;
  if (!f.currentValue) return r;
  if (r.value && f.currentValue.trim() === r.value) return { ...r, applied: true, reason: 'Already on the page' };
  if (r.status === 'exact') return { ...r, reason: 'The page already has a different value, so it was kept' };
  // Whoever filled it in, it no longer needs input.
  return makeResult(r.fieldId, 'exact', f.currentValue, 'Already answered on the page', { draftable: r.draftable, applied: true });
}

function missingRows(scan: PageScan, v: VaultSnapshot): PanelState['missingRows'] {
  const want: Record<SectionKind, number> = { work: workHistory(v).length, education: v.profile.education.length, website: websites(v).length };
  return (Object.entries(scan.sections ?? {}) as [SectionKind, number][])
    .map(([kind, have]) => ({ kind, have, want: Math.min(want[kind], MAX_ROWS) })).filter((r) => r.want > r.have);
}
