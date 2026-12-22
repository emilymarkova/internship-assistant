import type { ATSField } from '../types';
import { norm, normIdent } from '../util/text';

export type CanonicalKey =
  | 'firstName' | 'lastName' | 'fullName' | 'preferredName' | 'email' | 'phone' | 'phoneType' | 'phoneCountry'
  | 'addressLine1' | 'city' | 'state' | 'postalCode' | 'country' | 'location'
  | 'linkedin' | 'github' | 'portfolio'
  | 'school' | 'degree' | 'fieldOfStudy' | 'gpa' | 'graduationDate' | 'educationStart'
  | 'workAuthorized' | 'sponsorship' | 'relocate' | 'currentCompany' | 'currentTitle'
  | 'workTitle' | 'workCompany' | 'workLocation' | 'workCurrent' | 'workStart' | 'workEnd' | 'workDescription'
  | 'websiteUrl';

/**
 * Fields the assistant must never answer: legally or personally sensitive, or an
 * attestation only the applicant can make. They are also never sent to the LLM.
 */
const SENSITIVE: [RegExp, string][] = [
  [/\b(gender|sex|race|racial|ethnic|ethnicity|hispanic|latino|latina|latinx|veteran|military status|disability|disabled|disabilities|sexual orientation|transgender|lgbtq\w*|pronouns|demographic|eeo\w*|equal (employment )?opportunity)\b/, 'EEO and demographic questions are yours to answer'],
  [/\b(social security|ssn|date of birth|birth ?date|passport|national id|drivers? licen[cs]e|visa number)\b/, 'Sensitive identity detail'],
  [/\b(convicted|conviction|criminal|felony|misdemeanor|background check|drug test|security clearance|export control\w*|itar)\b/, 'Legal question: answer it yourself'],
  [/\b(salary|compensation|pay expectation\w*|hourly rate|desired pay)\b/, 'Pay expectations are your call'],
  [/\b(signature|sign here|i (agree|certify|acknowledge|consent|understand|confirm|attest)|terms (and|of)|privacy (policy|notice|statement)|arbitration|gdpr|consent)\b/, 'Attestation or consent: only you can give it'],
];

export function sensitiveReason(field: ATSField): string | null {
  const text = `${norm(field.label)} ${field.hints.map(normIdent).join(' ')}`;
  for (const [re, why] of SENSITIVE) if (re.test(text)) return why;
  return null;
}

const AUTOCOMPLETE: Record<string, CanonicalKey> = {
  'given-name': 'firstName', 'family-name': 'lastName', name: 'fullName', email: 'email', tel: 'phone', 'tel-national': 'phone',
  'address-line1': 'addressLine1', 'street-address': 'addressLine1', 'address-level2': 'city', 'address-level1': 'state',
  'postal-code': 'postalCode', country: 'country', 'country-name': 'country',
};

type Rule = [CanonicalKey, RegExp];

const WORK: Rule[] = [
  ['workCurrent', /\b(currently work|current(ly)? employ|current position|present)\b/],
  ['workTitle', /\b(job title|title|position|role)\b(?!.*descri)/],
  ['workCompany', /\b(company|employer|organi[sz]ation)\b/],
  ['workLocation', /\blocation\b/],
  ['workStart', /\b(start date|from|first year)\b/],
  ['workEnd', /\b(end date|to|last year)\b/],
  ['workDescription', /\b(description|responsibilities|summary)\b/],
];
const EDUCATION: Rule[] = [
  ['school', /\b(school|university|college|institution)\b/],
  ['degree', /\bdegree\b/],
  ['fieldOfStudy', /\b(field of study|major|discipline|area of study)\b/],
  ['gpa', /\b(gpa|grade average|grade point|overall result)\b/],
  ['educationStart', /\b(start date|from|first year|start)\b/],
  ['graduationDate', /\b(end date|to|last year|graduation|end)\b/],
];

/** Anchored: they match whole short labels, not words inside longer questions. */
const LABELS: Rule[] = [
  ['preferredName', /^(preferred|chosen) (first )?name\b.{0,30}$/],
  ['firstName', /^(legal |your )?(first|given) name( s)?$/],
  ['lastName', /^(legal |your )?((last|family) name|surname)( s)?$/],
  ['fullName', /^(your |full |legal |candidate )*name$/],
  ['email', /^(confirm |your |personal |school )*e ?mail( address)?( confirm\w*)?$/],
  ['phoneType', /^phone (device )?type$/],
  ['phoneCountry', /^(country|phone|country phone) code$/],
  ['phone', /^(your |mobile |cell |home |primary )*(phone|telephone|mobile|cell)( number)?$/],
  ['linkedin', /^(your )?linked ?in\b.{0,30}$/],
  ['github', /^(your )?git ?hub\b.{0,30}$/],
  ['portfolio', /^(your |personal )*(portfolio|web ?site|personal site|website or portfolio|portfolio or website)( url| link| website)?( or .{0,30})?$/],
  ['addressLine1', /^(street |home |mailing )?address( line)?( 1)?$/],
  ['city', /^(current )?(city|town)( or town)?$/],
  ['state', /^(current )?(state|province|region|state province|state or province|state region)$/],
  ['postalCode', /^(postal|zip|zip postal|postal zip)( code)?$/],
  ['country', /^(current )?country( region| of residence)?$/],
  ['location', /^(your |current )*location( city| city state)?$|^where are you (currently )?(located|based)$/],
  ['school', /^(current |your )?(school|university|college)( name| university| or university)*$/],
  ['degree', /^(current |your |highest )?degree( type| level| pursuing)?$/],
  ['fieldOfStudy', /^(your )?(major s|major|discipline|field of study|area of study)$/],
  ['gpa', /^(current |cumulative |overall |your )*(gpa|grade point average)( .{0,20})?$/],
  ['graduationDate', /^(your |expected |anticipated )*graduation( date| year| month year| month and year)?$|\bwhen (do|will|are) you (expect(ed|ing)? to |plan to |anticipate )?graduat\w+|^what is your (expected |anticipated )*graduation (date|year)$/],
  ['currentCompany', /^current (company|employer)$/],
  ['currentTitle', /^current (job )?(title|role|position)$/],
  ['relocate', /\b(willing|able|open) to relocate\b/],
  ['sponsorship', /\bsponsor(ship|ed)?\b/],
  ['workAuthorized', /\b(authori[sz]ed|eligible|right|legally (able|permitted)) to work\b|\bwork authori[sz]ation\b/],
];

/** Identifier-style hints (Workday automation ids, name/id attributes). */
const HINTS: Rule[] = [
  ['preferredName', /\bpreferred (first )?name\b/],
  ['firstName', /\b(first name|given name|fname)\b/],
  ['lastName', /\b(last name|family name|lname|surname)\b/],
  ['email', /^(applicant |candidate |user )?e ?mail( address)?$/],
  ['phoneType', /\bphone (device )?type\b/],
  ['phoneCountry', /\bcountry phone code\b/],
  ['phone', /\b(phone number|mobile phone)\b|^phone$/],
  ['linkedin', /\blinked ?in\b/],
  ['github', /\bgit ?hub\b/],
  ['addressLine1', /\baddress line ?1\b/],
  ['city', /\baddress(section)?( section)? city\b|^city$/],
  ['state', /\bcountry region\b/],
  ['postalCode', /\bpostal code\b|^zip$/],
];

export function canonicalKey(field: ATSField): CanonicalKey | null {
  const label = norm(field.label.replace(/\((required|optional)\)/gi, ''));
  const rules = field.section?.kind === 'work' ? WORK : field.section?.kind === 'education' ? EDUCATION : null;
  if (rules) {
    const idents = field.hints.map(normIdent);
    for (const text of [label, ...idents]) for (const [k, re] of rules) if (re.test(text)) return k;
    return null;
  }
  if (field.section?.kind === 'website') return 'websiteUrl';

  for (const h of field.hints) {
    const ac = h.startsWith('autocomplete:') ? AUTOCOMPLETE[h.slice(13).split(' ').pop()!] : undefined;
    // "name" autocomplete is often misapplied, so the label must at least mention a name.
    if (ac && (ac !== 'fullName' || /\bname\b/.test(label)) && !(ac === 'firstName' && /preferred/.test(label))) return ac;
  }
  for (const [k, re] of LABELS) if (re.test(label)) return k;
  // Hints only decide when the label is short: a long question that happens to have
  // name="email_question_3" is a question, not the email field.
  if (label.split(' ').length <= 4) {
    for (const h of field.hints) {
      if (h.startsWith('autocomplete:')) continue;
      for (const [k, re] of HINTS) if (re.test(normIdent(h))) return k;
    }
  }
  return null;
}

const QUESTION = /\b(why|describe|tell us|tell me|explain|share|what|how|which|discuss|walk us|give an example|cover letter|additional information|anything else|interest\w*|motivat\w*|proud)\b/;

export function isOpenEnded(field: ATSField): boolean {
  const label = norm(field.label);
  if (/\b(how did you (hear|find|learn)|referred|referral|referrer)\b/.test(label)) return false;
  if (field.kind === 'textarea') return label.length > 0;
  return field.kind === 'text' && label.split(' ').length >= 4 && QUESTION.test(label);
}
