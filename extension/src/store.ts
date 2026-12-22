import {
  applyOutbox, defaultLLMSettings, emptyOutbox, emptyVault, jobKey, mergeApplication, stamp, upsert,
  type ApplicationRecord, type ContextRef, type JobPosting, type LLMSettings, type Outbox, type PastApplicationQA, type VaultSnapshot,
} from '@ia/shared';

/** chrome.storage.local, limited to extension pages (see background.ts) so web pages and injected scripts can't read it. */
interface Local {
  vault: VaultSnapshot;
  outbox: Outbox;
  llm: LLMSettings;
  dashboardUrl: string;
  lastSync: string;
}
const defaults = (): Local => ({ vault: emptyVault(), outbox: emptyOutbox(), llm: defaultLLMSettings(), dashboardUrl: '', lastSync: '' });

export async function load(): Promise<Local> {
  return (await chrome.storage.local.get(defaults() as unknown as Record<string, unknown>)) as unknown as Local;
}
export const save = (patch: Partial<Local>) => chrome.storage.local.set(patch);

/** Vault as last synced, plus records created here since. */
export async function currentVault(): Promise<VaultSnapshot> {
  const s = await load();
  return applyOutbox(s.vault, s.outbox);
}

export async function addToArchive(qa: PastApplicationQA): Promise<void> {
  const { outbox } = await load();
  await save({ outbox: { ...outbox, archive: upsert(outbox.archive, qa) } });
}

export async function logApplication(a: ApplicationRecord): Promise<ApplicationRecord> {
  const { outbox } = await load();
  const known = (await currentVault()).applications;
  const old = known.find((x) => x.id === a.id) ?? known.find((x) => x.url && a.url && jobKey(x.url) === jobKey(a.url));
  const merged = mergeApplication(old, a);
  await save({ outbox: { ...outbox, applications: upsert(outbox.applications, merged) } });
  return merged;
}

export async function ackOutbox(stamps: string[]): Promise<void> {
  const { outbox } = await load();
  const done = new Set(stamps);
  await save({ outbox: { archive: outbox.archive.filter((x) => !done.has(stamp(x))), applications: outbox.applications.filter((x) => !done.has(stamp(x))) } });
}

/** Per-job memory for multi-step wizards; cleared when the browser closes. */
export interface JobMemory { job: JobPosting; contextUsed: ContextRef[] }

export async function rememberJob(job: JobPosting, contextUsed: ContextRef[] = []): Promise<JobMemory> {
  const key = `job:${jobKey(job.url)}`;
  const old = (await chrome.storage.session.get(key))[key] as JobMemory | undefined;
  const refs = new Map([...(old?.contextUsed ?? []), ...contextUsed].map((r) => [r.type + r.id, r]));
  const next: JobMemory = {
    job: {
      url: job.url, title: job.title || old?.job.title || '', company: job.company || old?.job.company || '',
      // Later steps of a wizard show little or no description; keep the fullest one seen.
      description: (old?.job.description.length ?? 0) > job.description.length ? old!.job.description : job.description,
    },
    contextUsed: [...refs.values()],
  };
  await chrome.storage.session.set({ [key]: next });
  return next;
}
export async function overrideJob(job: JobPosting): Promise<void> {
  const key = `job:${jobKey(job.url)}`;
  const old = (await chrome.storage.session.get(key))[key] as JobMemory | undefined;
  await chrome.storage.session.set({ [key]: { job, contextUsed: old?.contextUsed ?? [] } });
}
