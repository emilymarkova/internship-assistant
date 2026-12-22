import { APPLICATION_STATUSES, type ApplicationRecord, type PastApplicationQA, type VaultSnapshot } from '../types';

/**
 * Dashboard <-> extension protocol, carried by window.postMessage between the dashboard
 * page and the bridge content script. The bridge only runs on the dashboard URL the user
 * connected in the extension settings. LLM keys never travel over it.
 */
export const CHANNEL = 'ia-sync-v1';

/** Records created in the extension, waiting for the dashboard to store them. */
export interface Outbox { archive: PastApplicationQA[]; applications: ApplicationRecord[] }
export const emptyOutbox = (): Outbox => ({ archive: [], applications: [] });

export type ToExtension =
  | { type: 'hello' }
  | { type: 'push-vault'; vault: VaultSnapshot }
  | { type: 'ack-outbox'; stamps: string[] };
export type ToDashboard =
  | { type: 'ready'; outbox: Outbox; lastSync: string }
  | { type: 'vault-saved'; lastSync: string };

export interface Envelope<T> { channel: typeof CHANNEL; to: 'extension' | 'dashboard'; body: T }

/** Id + version, so an item changed again after being sent is not acknowledged away. */
export const stamp = (r: { id: string; updatedAt: string }) => `${r.id}@${r.updatedAt}`;

const rank = (s: ApplicationRecord['status']) => APPLICATION_STATUSES.indexOf(s);

/** Combine two copies of an application without moving its status backwards. */
export function mergeApplication(old: ApplicationRecord | undefined, next: ApplicationRecord): ApplicationRecord {
  if (!old) return next;
  const refs = new Map([...old.contextUsed, ...next.contextUsed].map((r) => [`${r.type}:${r.id}`, r]));
  return {
    ...old, ...next, id: old.id, date: old.date, notes: old.notes || next.notes, resumeId: next.resumeId || old.resumeId,
    status: rank(old.status) > rank(next.status) ? old.status : next.status, contextUsed: [...refs.values()],
  };
}

export function upsert<T extends { id: string }>(xs: T[], x: T): T[] {
  return xs.some((y) => y.id === x.id) ? xs.map((y) => (y.id === x.id ? x : y)) : [x, ...xs];
}

/** Apply extension-side records that the dashboard has not stored yet. */
export function applyOutbox(v: VaultSnapshot, o: Outbox): VaultSnapshot {
  return {
    ...v,
    archive: o.archive.reduce(upsert, v.archive),
    applications: o.applications.reduce((all, a) => upsert(all, mergeApplication(all.find((x) => x.id === a.id), a)), v.applications),
  };
}

export function isVault(x: unknown): x is VaultSnapshot {
  const v = x as VaultSnapshot;
  return !!v && v.version === 1 && typeof v.profile === 'object' && [v.experiences, v.resumes, v.archive, v.applications].every(Array.isArray);
}
