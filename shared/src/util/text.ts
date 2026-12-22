export const collapse = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** Lowercase, strip accents and punctuation, collapse whitespace. */
export function norm(s: string | null | undefined): string {
  return collapse(
    (s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' '),
  );
}

/** Normalize an identifier: "legalNameSection_firstName" -> "legal name section first name". */
export const normIdent = (s: string) => norm(s.replace(/([a-z0-9])([A-Z])/g, '$1 $2'));

const STOP = new Set(
  ('a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my of on or our '
  + 'please so such than that the their them then there these they this to us was we were what when where which who why will with would '
  + 'you your about tell describe role company job position team work working experience').split(' '),
);

/** Content words with a crude plural/suffix stem; enough for short-text retrieval. */
export function tokens(s: string): string[] {
  return norm(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 5 ? w.replace(/(ing|ed|es|s)$/, '') : w.replace(/s$/, '')));
}

export function lines(s: string): string[] {
  return s.split('\n').map((x) => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
}

export function list(s: string): string[] {
  return [...new Set(s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean))];
}

/** Identity of a job posting: drops query noise and Workday's /apply/... suffix. */
export function jobKey(url: string): string {
  try {
    const u = new URL(url);
    const p = u.pathname.replace(/\/apply(\/.*)?$/i, '').replace(/\/(application|autofillWithResume)\/?$/i, '').replace(/\/$/, '');
    const q = ['gh_jid', 'token', 'for', 'jobId', 'job_id', 'id']
      .filter((k) => u.searchParams.has(k)).map((k) => `${k}=${u.searchParams.get(k)}`).join('&');
    return `${u.host}${p}${q ? `?${q}` : ''}`.toLowerCase();
  } catch {
    return url;
  }
}
