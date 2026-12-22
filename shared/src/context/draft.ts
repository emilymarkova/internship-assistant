import { buildDraftPrompt, DRAFT_SCHEMA, DRAFT_SYSTEM_PROMPT } from '../llm/prompt';
import { LLMError, type LLMProvider } from '../llm/types';
import { makeResult } from '../matching/plan';
import { sensitiveReason } from '../matching/rules';
import type { ATSField, ContextRef, JobPosting, PrefillResult, VaultSnapshot } from '../types';
import { norm } from '../util/text';
import { archiveRef, experienceRef, gatherContext, rankArchive } from './retrieval';

export interface DraftOptions {
  /** Use exactly these items instead of automatic retrieval. */
  pinned?: ContextRef[];
  instruction?: string;
  previousDraft?: string;
  signal?: AbortSignal;
}

/** Draft one open-ended answer. Without an LLM, reuse a near-identical past answer. */
export async function draftAnswer(field: ATSField, job: JobPosting, vault: VaultSnapshot, llm: LLMProvider | null, o: DraftOptions = {}): Promise<PrefillResult> {
  const need = (reason: string, value = '') => makeResult(field.id, 'needs-input', value, reason, { draftable: true });
  const sensitive = sensitiveReason(field);
  if (sensitive) return makeResult(field.id, 'needs-input', '', sensitive);
  if (!llm) return reuse(field, job, vault, o.pinned) ?? need('Add an API key in the extension settings to draft this');

  const context = gatherContext(field.label, job, vault, o.pinned);
  if (!context.experiences.length && !context.pastAnswers.length) return need('Add experiences or past answers first, so the draft has facts to use');

  let raw: { answer?: unknown; used_ids?: unknown; missing?: unknown };
  try {
    raw = (await llm.generateJson({
      system: DRAFT_SYSTEM_PROMPT, schema: DRAFT_SCHEMA, signal: o.signal,
      user: buildDraftPrompt({
        question: field.label, maxLength: field.maxLength, singleLine: field.kind !== 'textarea', job, profile: vault.profile, context,
        previousDraft: o.previousDraft, instruction: o.instruction,
      }),
    })) as typeof raw;
  } catch (e) {
    if (e instanceof LLMError) return need(e.message);
    throw e;
  }
  const answer = typeof raw?.answer === 'string' ? raw.answer.trim() : '';
  const missing = typeof raw?.missing === 'string' ? raw.missing.trim() : '';
  if (!answer) return need(missing || 'Not enough context to answer this');

  const used = new Set(Array.isArray(raw.used_ids) ? raw.used_ids : []);
  const refs = [...context.experiences.map(experienceRef), ...context.pastAnswers.map(archiveRef)].filter((r) => used.has(r.id));
  if (field.maxLength && answer.length > field.maxLength) return { ...need(`Draft is over the ${field.maxLength}-character limit. Shorten it, then apply`, answer), contextUsed: refs };
  return makeResult(field.id, 'ai-draft', answer, missing ? `Check: ${missing}` : 'AI draft. Read it before you submit', { draftable: true, contextUsed: refs });
}

function reuse(field: ATSField, job: JobPosting, vault: VaultSnapshot, pinned?: ContextRef[]): PrefillResult | null {
  const pool = pinned ? vault.archive.filter((q) => pinned.some((p) => p.id === q.id)) : vault.archive;
  const best = rankArchive(field.label, job, pool, 1)[0];
  if (!best || (!pinned && best.score < 0.6)) return null;
  const q = best.item;
  const extra = { draftable: true, contextUsed: [archiveRef(q)] };
  const other = norm(q.company); // Prefix match, so the possessive "Acme's" counts too.
  if (other && other !== norm(job.company) && ` ${norm(q.answer)}`.includes(` ${other}`)) {
    return makeResult(field.id, 'needs-input', q.answer, `Past answer mentions ${q.company}. Edit it, then apply`, extra);
  }
  if (field.maxLength && q.answer.length > field.maxLength) return makeResult(field.id, 'needs-input', q.answer, `Past answer is over the ${field.maxLength}-character limit`, extra);
  return makeResult(field.id, 'ai-draft', q.answer, `Reused your ${q.company || 'past'} answer`, extra);
}
