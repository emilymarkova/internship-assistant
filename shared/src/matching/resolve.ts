import type { ATSField, ExperienceItem, VaultSnapshot, YesNo } from '../types';
import { norm } from '../util/text';
import { countriesIn, countryNames, stateNames } from './places';
import type { CanonicalKey } from './rules';

/** Values in preference order, or a reason why the profile can't answer. */
export type Resolved = { values: string[] } | { missing: string };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const ok = (...values: (string | undefined)[]): Resolved => {
  const v = [...new Set(values.filter((x): x is string => !!x?.trim()))];
  return v.length ? { values: v } : { missing: 'Not in your profile yet' };
};

export function dateForms(ym: string, kind?: ATSField['kind']): Resolved {
  const m = /^(\d{4})-(\d{2})/.exec(ym);
  if (!m) return { missing: 'Date not in your profile yet' };
  const [, y, mm] = m as unknown as [string, string, string];
  if (kind === 'number') return { values: [y] };
  const i = Number(mm) - 1;
  const season = i >= 2 && i <= 5 ? 'Spring' : i >= 6 && i <= 7 ? 'Summer' : 'Fall';
  return { values: [`${MONTHS[i]} ${y}`, `${MONTHS[i]!.slice(0, 3)} ${y}`, `${mm}/${y}`, `${y}-${mm}`, `${season} ${y}`, y] };
}

function degreeForms(d: string): Resolved {
  const n = norm(d);
  if (!n) return ok();
  const level: [RegExp, string[]][] = [
    [/\b(phd|ph d|doctor\w*)\b/, ['Doctor of Philosophy', 'PhD', 'Ph.D.', 'Doctorate']],
    [/\b(master\w*|m ?s|m ?eng|m ?a|mba)\b/, ["Master's Degree", "Master's", 'Masters']],
    [/\b(bachelor\w*|b ?s|b ?a|b ?eng|b ?sc|undergraduate)\b/, ["Bachelor's Degree", "Bachelor's", 'Bachelors']],
    [/\bassociate\w*\b/, ["Associate's Degree", "Associate's", 'Associates']],
  ];
  const abbr = /bachelor of science|^b ?sc?$/.test(n) ? ['Bachelor of Science', 'BS', 'B.S.'] : /bachelor of arts|^b ?a$/.test(n) ? ['Bachelor of Arts', 'BA', 'B.A.']
    : /master of science|^m ?s$/.test(n) ? ['Master of Science', 'MS', 'M.S.'] : [];
  return ok(d, ...abbr, ...(level.find(([re]) => re.test(n))?.[1] ?? []));
}

const yn = (v: YesNo | boolean): string => (v === true || v === 'yes' ? 'Yes' : v === false || v === 'no' ? 'No' : '');

export function byRecency(a: ExperienceItem, b: ExperienceItem): number {
  return Number(b.current) - Number(a.current) || (b.endDate || b.startDate).localeCompare(a.endDate || a.startDate);
}
export const workHistory = (v: VaultSnapshot) =>
  v.experiences.filter((e) => e.kind === 'work' || e.kind === 'research').sort(byRecency);

export const websites = (v: VaultSnapshot) => {
  const l = v.profile.links;
  return [l.linkedin, l.github, l.portfolio, l.other].filter(Boolean);
};

function authorization(field: ATSField, vault: VaultSnapshot, key: CanonicalKey): Resolved {
  const { authorizedCountries, requiresSponsorship } = vault.profile.workAuthorization;
  const mine = new Set(authorizedCountries.map((c) => countryNames(c)[0]!));
  const asked = countriesIn(field.label, authorizedCountries);
  if (asked.some((c) => !mine.has(c))) return { missing: 'Asks about a country your profile does not cover' };
  if (!mine.size) return { missing: 'Work authorization is not in your profile yet' };

  if (key === 'sponsorship') {
    if (!requiresSponsorship) return { missing: 'Sponsorship answer is not in your profile yet' };
    const n = norm(field.label);
    // "Can you work without sponsorship?" flips the answer.
    if (/\b(without|no need for|not require)\b/.test(n)) return ok(yn(requiresSponsorship === 'no'));
    // Anything that is not clearly "do you need it?" is left to the applicant.
    if (!/\b(require|need|sponsorship)\b/.test(n)) return { missing: 'Check the wording of this sponsorship question' };
    return ok(yn(requiresSponsorship));
  }
  if (!asked.length) return { missing: "The question doesn't name a country. Confirm it covers this job's location" };
  return ok('Yes');
}

export function resolveKey(key: CanonicalKey, field: ATSField, vault: VaultSnapshot): Resolved {
  const p = vault.profile;
  const a = p.address;
  const i = field.section?.index ?? 0;
  const edu = p.education[i];
  const job = field.section?.kind === 'work' ? workHistory(vault)[i] : undefined;
  const current = workHistory(vault).find((e) => e.current);
  switch (key) {
    case 'firstName': return ok(p.firstName);
    case 'lastName': return ok(p.lastName);
    case 'fullName': return p.firstName && p.lastName ? ok(`${p.firstName} ${p.lastName}`) : ok();
    case 'preferredName': return ok(p.preferredName, p.preferredName ? undefined : p.firstName);
    case 'email': return ok(p.email);
    case 'phone': return ok(p.phone);
    case 'phoneType': return ok(p.phoneType, ...(/mobile|cell/i.test(p.phoneType) ? ['Mobile', 'Cell', 'Cell Phone', 'Personal Cell'] : []));
    case 'phoneCountry':
    case 'country': return a.country ? ok(...countryNames(a.country)) : ok();
    case 'addressLine1': return ok(a.line1);
    case 'city': return ok(a.city);
    case 'state': return a.state ? ok(...stateNames(a.state)) : ok();
    case 'postalCode': return ok(a.postalCode);
    case 'location': {
      if (!a.city) return ok();
      const [full, abbr] = stateNames(a.state);
      return ok([a.city, abbr ?? full].filter(Boolean).join(', '), [a.city, full].filter(Boolean).join(', '),
        [a.city, full, a.country].filter(Boolean).join(', '));
    }
    case 'linkedin': return ok(p.links.linkedin);
    case 'github': return ok(p.links.github);
    case 'portfolio': return ok(p.links.portfolio);
    case 'websiteUrl': return ok(websites(vault)[i]);
    case 'school': return ok(edu?.school);
    case 'degree': return degreeForms(edu?.degree ?? '');
    case 'fieldOfStudy': return ok(edu?.fieldOfStudy);
    case 'gpa': return ok(edu?.gpa);
    case 'educationStart': return dateForms(edu?.startDate ?? '', field.kind);
    case 'graduationDate': return dateForms((i === 0 && p.graduationDate) || edu?.endDate || '', field.kind);
    case 'workAuthorized':
      // "authorized to work ... without sponsorship" depends on both answers.
      return /\bsponsor/.test(norm(field.label)) ? authorization(field, vault, 'sponsorship') : authorization(field, vault, key);
    case 'sponsorship': return authorization(field, vault, key);
    case 'relocate': return ok(yn(p.willingToRelocate));
    case 'currentCompany': return ok(current?.organization);
    case 'currentTitle': return ok(current?.title);
    case 'workTitle': return ok(job?.title);
    case 'workCompany': return ok(job?.organization);
    case 'workLocation': return ok(job?.location);
    case 'workCurrent': return job ? ok(yn(job.current)) : ok();
    case 'workStart': return dateForms(job?.startDate ?? '', field.kind);
    case 'workEnd': return job?.current ? { missing: 'Current role: leave the end date blank' } : dateForms(job?.endDate ?? '', field.kind);
    case 'workDescription': return ok(job ? [job.summary, ...job.bullets.map((b) => `• ${b}`)].filter(Boolean).join('\n') : '');
  }
}
