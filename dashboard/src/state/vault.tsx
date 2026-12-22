import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { applyOutbox, CHANNEL, emptyVault, nowIso, stamp, upsert, type Envelope, type ToDashboard, type ToExtension, type VaultSnapshot } from '@ia/shared';
import type { FirebaseSession } from '../storage/firebase';
import { createLocalStore } from '../storage/local';
import type { CollectionName, Collections, VaultStore } from '../storage/types';
import { envFirebase, loadSettings, saveSettings, type Settings } from './settings';

interface VaultContext {
  status: 'loading' | 'signed-out' | 'ready' | 'error';
  error: string;
  dismissError(): void;
  vault: VaultSnapshot;
  store: VaultStore | null;
  settings: Settings;
  updateSettings(patch: Partial<Settings>): void;
  firebase: FirebaseSession | null;
  userEmail: string;
  put<K extends CollectionName>(name: K, item: Collections[K]): Promise<void>;
  remove(name: CollectionName, id: string): Promise<void>;
  /** Upsert everything in a snapshot (import, sample data, copy to cloud). */
  merge(v: VaultSnapshot): Promise<void>;
  extension: { connected: boolean; lastSync: string };
}

const Ctx = createContext<VaultContext>(null!);
export const useVault = () => useContext(Ctx);

const post = (body: ToExtension) => window.postMessage({ channel: CHANNEL, to: 'extension', body } satisfies Envelope<ToExtension>, location.origin);

export function VaultProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(loadSettings);
  const [status, setStatus] = useState<VaultContext['status']>('loading');
  const [error, setError] = useState('');
  const [vault, setVault] = useState(emptyVault);
  const [store, setStore] = useState<VaultStore | null>(null);
  const [firebase, setFirebase] = useState<FirebaseSession | null>(null);
  const [userEmail, setUserEmail] = useState('');
  const [extension, setExtension] = useState({ connected: false, lastSync: '' });
  const latest = useRef(vault);
  latest.current = vault;

  const config = settings.firebase ?? envFirebase;
  const configKey = settings.mode === 'firebase' ? JSON.stringify(config) : 'local';

  useEffect(() => {
    let live = true;
    let off = () => {};
    setStatus('loading'); setError(''); setStore(null); setFirebase(null); setUserEmail(''); setVault(emptyVault());
    const open = async (s: VaultStore) => {
      const v = await s.load();
      if (live) { setStore(s); setVault(v); setStatus('ready'); }
    };
    const fail = (e: unknown) => { if (live) { setError((e as Error).message); setStatus('error'); } };
    (async () => {
      if (settings.mode === 'local' || !config) return open(await createLocalStore());
      const fb = await (await import('../storage/firebase')).connectFirebase(config);
      if (!live) return;
      setFirebase(fb);
      off = fb.onUser((u) => {
        setUserEmail(u?.email ?? '');
        if (u) open(fb.storeFor(u.uid)).catch(fail);
        else { setStore(null); setVault(emptyVault()); setStatus('signed-out'); }
      });
    })().catch(fail);
    return () => { live = false; off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- configKey captures both inputs
  }, [configKey]);

  /** Update the screen first; put things back and say so if the write fails. */
  const write = useCallback(async (next: (v: VaultSnapshot) => VaultSnapshot, persist: () => Promise<void>) => {
    setVault(next);
    try { await persist(); } catch (e) {
      setError(`Could not save: ${(e as Error).message}`);
      if (store) setVault(await store.load().catch(() => latest.current));
      throw e;
    }
  }, [store]);

  const put = useCallback<VaultContext['put']>((name, item) => {
    if (!store) return Promise.reject(new Error('Storage is not ready'));
    return write((v) => (name === 'profile' ? { ...v, profile: item as never } : { ...v, [name]: upsert(v[name] as { id: string }[], item) }), () => store.put(name, item));
  }, [store, write]);

  const remove = useCallback<VaultContext['remove']>((name, id) => {
    if (!store || name === 'profile') return Promise.resolve();
    return write((v) => ({ ...v, [name]: (v[name] as { id: string }[]).filter((x) => x.id !== id) }), () => store.remove(name, id));
  }, [store, write]);

  const merge = useCallback<VaultContext['merge']>(async (v) => {
    if (!store) return;
    await store.put('profile', v.profile);
    for (const c of ['experiences', 'resumes', 'archive', 'applications'] as const) await Promise.all(v[c].map((x) => store.put(c, x as never)));
    setVault(await store.load());
  }, [store]);

  /* ---- Extension sync ---- */
  useEffect(() => {
    if (status !== 'ready' || !store) return;
    const onMessage = async (e: MessageEvent<Envelope<ToDashboard>>) => {
      if (e.source !== window || e.origin !== location.origin || e.data?.channel !== CHANNEL || e.data.to !== 'dashboard') return;
      const m = e.data.body;
      setExtension({ connected: true, lastSync: m.lastSync });
      if (m.type !== 'ready') return;
      const items = [...m.outbox.archive, ...m.outbox.applications];
      if (items.length) {
        const next = applyOutbox(latest.current, m.outbox);
        try {
          for (const a of m.outbox.archive) await store.put('archive', a);
          for (const a of m.outbox.applications) await store.put('applications', next.applications.find((x) => x.id === a.id)!);
        } catch (err) { setError(`Could not store records from the extension: ${(err as Error).message}`); return; }
        // Only now is it safe for the extension to forget them.
        latest.current = next;
        setVault(next);
        post({ type: 'ack-outbox', stamps: items.map(stamp) });
      }
      post({ type: 'push-vault', vault: latest.current });
    };
    const hello = () => post({ type: 'hello' });
    window.addEventListener('message', onMessage);
    window.addEventListener('focus', hello);
    hello();
    return () => { window.removeEventListener('message', onMessage); window.removeEventListener('focus', hello); };
  }, [status, store]);

  useEffect(() => {
    if (status !== 'ready' || !extension.connected) return;
    const t = setTimeout(() => post({ type: 'push-vault', vault }), 500);
    return () => clearTimeout(t);
  }, [vault, status, extension.connected]);

  const value = useMemo<VaultContext>(() => ({
    status, error, dismissError: () => setError(''), vault, store, settings, firebase, userEmail, put, remove, merge, extension,
    updateSettings: (patch) => setSettings((s) => { const n = { ...s, ...patch }; saveSettings(n); return n; }),
  }), [status, error, vault, store, settings, firebase, userEmail, put, remove, merge, extension]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const touch = <T extends { updatedAt: string }>(x: T): T => ({ ...x, updatedAt: nowIso() });
