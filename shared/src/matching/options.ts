import { norm } from '../util/text';

const stripDialCode = (s: string) => s.replace(/ \d{1,4}$/, '');

/**
 * Pick the option meaning the same thing as one of `candidates` (best first).
 * Returns -1 when nothing matches *or the match is ambiguous*: a wrong dropdown
 * answer is worse than an empty one.
 */
export function matchOption(options: string[], candidates: string[]): number {
  const opts = options.map((o) => stripDialCode(norm(o)));
  const cands = candidates.map(norm).filter(Boolean);
  for (const c of cands) {
    const exact = opts.indexOf(stripDialCode(c));
    if (exact >= 0) return exact;
  }
  for (const c of cands) {
    if (c.length < 2) continue;
    const isYesNo = c === 'yes' || c === 'no';
    const hits = opts.flatMap((o, i) => (o.startsWith(isYesNo ? `${c} ` : c) ? [i] : []));
    if (hits.length === 1) return hits[0]!;
  }
  return -1;
}
