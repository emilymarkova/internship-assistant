import { emptyVault } from '@ia/shared';
import { openDB } from 'idb';
import { assemble, COLLECTIONS, type VaultStore } from './types';

/** Local-first mode: everything, PDFs included, lives in this browser's IndexedDB. */
export async function createLocalStore(): Promise<VaultStore> {
  const db = await openDB('dossier', 1, {
    upgrade(d) {
      for (const c of COLLECTIONS) d.createObjectStore(c, { keyPath: 'id' });
      d.createObjectStore('files');
    },
  });
  // Ask the browser not to evict this under storage pressure.
  void navigator.storage?.persist?.();
  return {
    mode: 'local',
    async load() {
      const [profile, experiences, resumes, archive, applications] = await Promise.all(COLLECTIONS.map((c) => db.getAll(c)));
      return assemble(emptyVault(), { profile: profile!, experiences: experiences!, resumes: resumes!, archive: archive!, applications: applications! });
    },
    put: async (name, item) => { await db.put(name, item); },
    remove: (name, id) => db.delete(name, id),
    putFile: async (id, file) => { await db.put('files', file, id); },
    async fileUrl(id) {
      const f = (await db.get('files', id)) as Blob | undefined;
      return f ? URL.createObjectURL(f) : null;
    },
    removeFile: (id) => db.delete('files', id),
  };
}
