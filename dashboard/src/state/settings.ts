import { defaultLLMSettings, type LLMSettings } from '@ia/shared';

export interface FirebaseConfig { apiKey: string; authDomain: string; projectId: string; storageBucket: string; appId: string }
export const FIREBASE_KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'appId'] as const;

/** Kept in localStorage only: never written to Firestore, exports, or the extension bridge. */
export interface Settings { mode: 'local' | 'firebase'; firebase: FirebaseConfig | null; llm: LLMSettings }

const KEY = 'dossier.settings';
const env = import.meta.env;
export const envFirebase: FirebaseConfig | null = env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID ? {
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '', projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '', appId: env.VITE_FIREBASE_APP_ID ?? '',
} : null;

export function loadSettings(): Settings {
  const base: Settings = { mode: 'local', firebase: null, llm: defaultLLMSettings() };
  try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return base; }
}
export const saveSettings = (s: Settings) => localStorage.setItem(KEY, JSON.stringify(s));

/** Accepts JSON or the JavaScript snippet the Firebase console shows. */
export function parseFirebaseConfig(text: string): FirebaseConfig | null {
  const get = (k: string) => new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`).exec(text)?.[1] ?? '';
  const c = Object.fromEntries(FIREBASE_KEYS.map((k) => [k, get(k)])) as unknown as FirebaseConfig;
  return c.apiKey && c.projectId ? c : null;
}
