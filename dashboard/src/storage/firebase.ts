import { emptyVault } from '@ia/shared';
import { initializeApp, getApps, deleteApp, type FirebaseOptions } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, initializeFirestore, setDoc } from 'firebase/firestore';
import { deleteObject, getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { assemble, COLLECTIONS, type VaultStore } from './types';

/** Loaded with import(), so local mode never downloads the Firebase SDK. */
export interface FirebaseSession {
  onUser(cb: (user: User | null) => void): () => void;
  signInGoogle(): Promise<void>;
  signInEmail(email: string, password: string, create: boolean): Promise<void>;
  signOut(): Promise<void>;
  storeFor(uid: string): VaultStore;
}

export async function connectFirebase(config: FirebaseOptions): Promise<FirebaseSession> {
  await Promise.all(getApps().map(deleteApp));
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  const files = () => getStorage(app);

  return {
    onUser: (cb) => onAuthStateChanged(auth, cb),
    signInGoogle: async () => { await signInWithPopup(auth, new GoogleAuthProvider()); },
    signInEmail: async (e, p, create) => { await (create ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, e, p); },
    signOut: () => signOut(auth),
    // Layout: users/{uid}/{collection}/{id}, PDFs at users/{uid}/resumes/{id}.pdf. See firestore.rules.
    storeFor(uid) {
      const file = (id: string) => ref(files(), `users/${uid}/resumes/${id}.pdf`);
      const missing = (e: { code?: string }) => { if (e.code !== 'storage/object-not-found') throw e; return null; };
      return {
        mode: 'firebase',
        async load() {
          const [profile, experiences, resumes, archive, applications] = await Promise.all(
            COLLECTIONS.map(async (c) => (await getDocs(collection(db, 'users', uid, c))).docs.map((d) => d.data())));
          return assemble(emptyVault(), { profile, experiences, resumes, archive, applications } as unknown as Parameters<typeof assemble>[1]);
        },
        put: (name, item) => setDoc(doc(db, 'users', uid, name, item.id), item),
        remove: (name, id) => deleteDoc(doc(db, 'users', uid, name, id)),
        putFile: async (id, f) => { await uploadBytes(file(id), f, { contentType: 'application/pdf' }); },
        fileUrl: (id) => getDownloadURL(file(id)).catch(missing),
        removeFile: async (id) => { await deleteObject(file(id)).catch(missing); },
      };
    },
  };
}
