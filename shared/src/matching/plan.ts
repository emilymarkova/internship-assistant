import type { ATSField, PrefillResult, PrefillStatus, VaultSnapshot } from '../types';
import { matchOption } from './options';
import { resolveKey } from './resolve';
import { canonicalKey, isOpenEnded, sensitiveReason } from './rules';

/** Workday renders these single answers as multi-select prompts; anything else multi-select is left to you. */
const SINGLE_ANSWER_PROMPTS = new Set(['school', 'fieldOfStudy', 'phoneCountry', 'country', 'state', 'degree']);

export function makeResult(fieldId: string, status: PrefillStatus, value: string, reason: string, extra: Partial<PrefillResult> = {}): PrefillResult {
  return { fieldId, status, value, reason, contextUsed: [], draftable: false, applied: false, edited: false, ...extra };
}

/** Decide what each field gets before touching the page or calling an LLM. */
export function planField(field: ATSField, vault: VaultSnapshot): PrefillResult {
  const need = (reason: string, draftable = false) => makeResult(field.id, 'needs-input', '', reason, { draftable });

  if (field.kind === 'file') return need('Upload the file yourself');
  const sensitive = sensitiveReason(field);
  if (sensitive) return need(sensitive);

  const key = canonicalKey(field);
  if ((field.kind === 'multiselect' || field.kind === 'checkbox-group') && !(key && field.kind === 'multiselect' && SINGLE_ANSWER_PROMPTS.has(key))) {
    return need('Multi-select: pick the options that apply');
  }
  if (key) {
    const r = resolveKey(key, field, vault);
    if ('missing' in r) return need(r.missing);
    if (field.options?.length && field.kind !== 'checkbox') {
      const hit = matchOption(field.options, r.values);
      if (hit < 0) return need(`No option clearly matches "${r.values[0]}"`);
      return makeResult(field.id, 'exact', field.options[hit]!, 'From your profile');
    }
    return makeResult(field.id, 'exact', r.values[0]!, 'From your profile', { alternates: r.values.slice(1) });
  }
  if (isOpenEnded(field)) return need('Open-ended question, not drafted yet', true);
  return need(field.required ? "Your profile doesn't cover this" : "Optional. Your profile doesn't cover this");
}

export const planPrefill = (fields: ATSField[], vault: VaultSnapshot) => fields.map((f) => planField(f, vault));
