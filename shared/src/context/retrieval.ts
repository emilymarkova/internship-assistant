import type { ContextRef, ExperienceItem, JobPosting, PastApplicationQA, ResumeVersion, VaultSnapshot } from '../types';
import { norm, tokens } from '../util/text';

type Weights = Map<string, number>;

/** Inverse document frequency over the user's own library, so ubiquitous words count less. */
function idf(docs: string[][]): (t: string) => number {
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  return (t) => Math.log(1 + docs.length / (1 + (df.get(t) ?? 0)));
}

function vector(ts: string[], w: (t: string) => number): Weights {
  const v: Weights = new Map();
  for (const t of ts) v.set(t, (v.get(t) ?? 0) + 1);
  for (const [t, n] of v) v.set(t, (1 + Math.log(n)) * w(t));
  return v;
}

function cosine(a: Weights, b: Weights): number {
  let dot = 0;
  for (const [t, x] of a) dot += x * (b.get(t) ?? 0);
  const len = (v: Weights) => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0));
  return dot ? dot / (len(a) * len(b)) : 0;
}

export interface Scored<T> { item: T; score: number }
const top = <T>(xs: Scored<T>[], n: number) => xs.sort((a, b) => b.score - a.score).slice(0, n);

export function rankExperiences(question: string, job: JobPosting, items: ExperienceItem[], n = 4): Scored<ExperienceItem>[] {
  const docs = items.map((e) => tokens([e.title, e.organization, e.summary, ...e.bullets, ...e.tags, ...e.tags].join(' ')));
  const w = idf(docs);
  const q = vector(tokens(question), w);
  const jd = vector(tokens(`${job.title} ${job.title} ${job.description}`), w);
  const text = ` ${norm(`${question} ${job.title} ${job.description}`)} `;
  return top(items.map((item, i) => {
    const v = vector(docs[i]!, w);
    // An explicit tag that appears in the posting is a strong, deliberate signal.
    const tagHits = item.tags.filter((t) => text.includes(` ${norm(t)} `)).length;
    return { item, score: 0.5 * cosine(q, v) + 0.5 * cosine(jd, v) + 0.12 * Math.min(tagHits, 3) };
  }), n);
}

export function rankArchive(question: string, job: JobPosting, items: PastApplicationQA[], n = 3): Scored<PastApplicationQA>[] {
  const docs = items.map((q) => tokens(q.question));
  const w = idf(docs);
  const qv = vector(tokens(question), w);
  const jv = vector(tokens(`${job.title} ${job.description}`), () => 1);
  return top(items.map((item, i) => {
    const same = norm(item.question) === norm(question) ? 1 : cosine(qv, vector(docs[i]!, w));
    const role = cosine(jv, vector(tokens(`${item.role} ${item.jobDescription}`), () => 1));
    return { item, score: 0.85 * same + 0.15 * role };
  }), n);
}

/** Best-fitting resume by its notes and tags. Only a suggestion: uploading stays manual. */
export function suggestResume(job: JobPosting, resumes: ResumeVersion[]): ResumeVersion | undefined {
  const jd = vector(tokens(`${job.title} ${job.title} ${job.description}`), () => 1);
  return top(resumes.map((item) => ({ item, score: cosine(jd, vector(tokens([item.name, item.notes, ...item.tags].join(' ')), () => 1)) })), 1)[0]?.item;
}

export const experienceRef = (e: ExperienceItem): ContextRef => ({ type: 'experience', id: e.id, label: [e.title, e.organization].filter(Boolean).join(', ') });
export const archiveRef = (q: PastApplicationQA): ContextRef => ({ type: 'archive', id: q.id, label: `${q.company || 'Past answer'}: ${q.question}` });

export interface DraftContext { experiences: ExperienceItem[]; pastAnswers: PastApplicationQA[] }

/** Automatic retrieval, or exactly the items the user pinned. */
export function gatherContext(question: string, job: JobPosting, vault: VaultSnapshot, pinned?: ContextRef[]): DraftContext {
  if (pinned) {
    const has = (type: ContextRef['type'], id: string) => pinned.some((p) => p.type === type && p.id === id);
    return { experiences: vault.experiences.filter((e) => has('experience', e.id)), pastAnswers: vault.archive.filter((q) => has('archive', q.id)) };
  }
  return {
    experiences: rankExperiences(question, job, vault.experiences).map((s) => s.item),
    pastAnswers: rankArchive(question, job, vault.archive).filter((s) => s.score > 0.08).map((s) => s.item),
  };
}
