import { norm } from '../util/text';

const STATES = 'AL:Alabama,AK:Alaska,AZ:Arizona,AR:Arkansas,CA:California,CO:Colorado,CT:Connecticut,DE:Delaware,DC:District of Columbia,FL:Florida,GA:Georgia,HI:Hawaii,ID:Idaho,IL:Illinois,IN:Indiana,IA:Iowa,KS:Kansas,KY:Kentucky,LA:Louisiana,ME:Maine,MD:Maryland,MA:Massachusetts,MI:Michigan,MN:Minnesota,MS:Mississippi,MO:Missouri,MT:Montana,NE:Nebraska,NV:Nevada,NH:New Hampshire,NJ:New Jersey,NM:New Mexico,NY:New York,NC:North Carolina,ND:North Dakota,OH:Ohio,OK:Oklahoma,OR:Oregon,PA:Pennsylvania,RI:Rhode Island,SC:South Carolina,SD:South Dakota,TN:Tennessee,TX:Texas,UT:Utah,VT:Vermont,VA:Virginia,WA:Washington,WV:West Virginia,WI:Wisconsin,WY:Wyoming,AB:Alberta,BC:British Columbia,MB:Manitoba,NB:New Brunswick,NL:Newfoundland and Labrador,NS:Nova Scotia,ON:Ontario,PE:Prince Edward Island,QC:Quebec,SK:Saskatchewan'
  .split(',').map((p) => p.split(':') as [string, string]);

const COUNTRIES: string[][] = [
  ['United States', 'United States of America', 'USA', 'US', 'U.S.', 'U.S.A.', 'America'],
  ['United Kingdom', 'UK', 'U.K.', 'Great Britain'],
  ['Canada'], ['Australia'], ['India'], ['Germany'], ['France'], ['Ireland'], ['Netherlands', 'The Netherlands'],
  ['Singapore'], ['Japan'], ['Switzerland'], ['Sweden'], ['Spain'], ['Poland'], ['Israel'], ['Brazil'], ['Mexico'],
  ['China'], ['Hong Kong'], ['South Korea', 'Korea, Republic of'], ['New Zealand'], ['European Union', 'EU'],
];

export function stateNames(s: string): string[] {
  const n = norm(s);
  const hit = STATES.find(([a, b]) => norm(a) === n || norm(b) === n);
  return hit ? [hit[1], hit[0]] : [s];
}

export function countryNames(s: string): string[] {
  const n = norm(s);
  return COUNTRIES.find((g) => g.some((x) => norm(x) === n)) ?? [s];
}

/** Canonical names of the countries mentioned in a question. "us" only counts in caps ("contact us"). */
export function countriesIn(text: string, extra: string[] = []): string[] {
  const n = ` ${norm(text)} `;
  const upper = /\b(US|U\.S\.?|USA)\b/.test(text);
  const groups = [...COUNTRIES, ...extra.map((e) => countryNames(e))];
  const found = groups.filter((g) => g.some((x) => (norm(x) === 'us' || norm(x) === 'u s' ? upper : n.includes(` ${norm(x)} `))));
  return [...new Set(found.map((g) => g[0]!))];
}
