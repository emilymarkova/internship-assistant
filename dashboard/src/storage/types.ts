import type { ApplicationRecord, ExperienceItem, PastApplicationQA, ResumeVersion, UserProfile, VaultSnapshot } from '@ia/shared';

export interface Collections {
  profile: UserProfile;
  experiences: ExperienceItem;
  resumes: ResumeVersion;
  archive: PastApplicationQA;
  applications: ApplicationRecord;
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = ['profile', 'experiences', 'resumes', 'archive', 'applications'];

/** Everything the app needs from a backend. Local and Firebase implement the same five calls. */
export interface VaultStore {
  readonly mode: 'local' | 'firebase';
  load(): Promise<VaultSnapshot>;
  put<K extends CollectionName>(name: K, item: Collections[K]): Promise<void>;
  remove(name: CollectionName, id: string): Promise<void>;
  putFile(id: string, file: Blob): Promise<void>;
  /** URL for viewing a stored resume, or null if the file is missing. */
  fileUrl(id: string): Promise<string | null>;
  removeFile(id: string): Promise<void>;
}

const newest = <T extends { updatedAt: string }>(xs: T[]) => xs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

export function assemble(empty: VaultSnapshot, r: { [K in CollectionName]: Collections[K][] }): VaultSnapshot {
  return {
    version: 1, profile: { ...empty.profile, ...r.profile[0] },
    experiences: newest(r.experiences), resumes: newest(r.resumes), archive: newest(r.archive), applications: newest(r.applications),
  };
}
