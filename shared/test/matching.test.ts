import { describe, expect, it } from 'vitest';
import { emptyVault, matchOption, planField, sampleVault, type ATSField } from '../src';

const v = sampleVault();
const f = (label: string, x: Partial<ATSField> = {}): ATSField => ({ id: label, label, kind: 'text', required: false, currentValue: '', hints: [], ...x });
const plan = (label: string, x?: Partial<ATSField>, vault = v) => planField(f(label, x), vault);

describe('exact matches', () => {
  it.each([
    ['First Name', 'Maya'], ['Legal Last Name', 'Okafor'], ['Full name', 'Maya Okafor'], ['Email Address', 'maya.okafor@example.edu'],
    ['LinkedIn Profile', 'https://www.linkedin.com/in/maya-example'], ['GitHub URL', 'https://github.com/maya-example'], ['Website', 'https://maya.example.dev'],
    ['School', 'University of Michigan'], ['Expected graduation date', 'May 2028'], ['When do you expect to graduate?', 'May 2028'], ['Location (City)', 'Ann Arbor, MI'],
  ])('%s', (label, value) => expect(plan(label)).toMatchObject({ status: 'exact', value }));

  it.each(['Company name of your reference', 'Email of your manager', 'How did you hear about us?', 'Emergency contact phone number'])('does not guess at "%s"', (l) =>
    expect(plan(l).status).toBe('needs-input'));

  it('ignores a misleading name attribute on a long question', () => {
    expect(plan('Why does our email product matter to you personally?', { kind: 'textarea', hints: ['email'] })).toMatchObject({ status: 'needs-input', draftable: true });
  });
  it('uses the right row in repeating sections', () => {
    expect(plan('Job Title', { section: { kind: 'work', index: 0 } }).value).toBe('Software Assistant');
    expect(plan('Job Title', { section: { kind: 'work', index: 1 } }).status).toBe('needs-input');
    expect(plan('To', { kind: 'date', section: { kind: 'work', index: 0 } }).reason).toMatch(/leave the end date blank/);
  });
});

describe('work authorization', () => {
  const yn = { kind: 'radio' as const, options: ['Yes', 'No'] };
  it('answers for covered countries only', () => {
    expect(plan('Are you legally authorized to work in the United States?', yn)).toMatchObject({ status: 'exact', value: 'Yes' });
    expect(plan('Are you legally authorized to work in Canada?', yn).status).toBe('needs-input');
    expect(plan('Are you authorized to work in the country where this job is located?', yn).status).toBe('needs-input');
  });
  it('handles sponsorship wording', () => {
    expect(plan('Will you now or in the future require visa sponsorship to work in the US?', yn).value).toBe('No');
    expect(plan('Can you work in the US without sponsorship?', yn).value).toBe('Yes');
    expect(plan('Are you authorized to work in the U.S. without sponsorship?', yn).value).toBe('Yes');
    expect(plan('Will you require sponsorship?', yn, emptyVault()).status).toBe('needs-input');
  });
});

describe('fields left to the applicant', () => {
  it.each(['Gender', 'Race/Ethnicity', 'Veteran Status', 'Do you have a disability?', 'Pronouns', 'Desired salary', 'Date of birth', 'I certify that the above is true',
    'Have you ever been convicted of a felony?', 'Signature'])('%s', (l) => {
    const r = plan(l, { kind: 'select', options: ['Yes', 'No'] });
    expect(r).toMatchObject({ status: 'needs-input', draftable: false, value: '' });
  });
  it('files and multi-selects', () => {
    expect(plan('Resume/CV', { kind: 'file' }).status).toBe('needs-input');
    expect(plan('Skills', { kind: 'multiselect' }).status).toBe('needs-input');
    expect(plan('School or University', { kind: 'multiselect', section: { kind: 'education', index: 0 } }).status).toBe('exact');
  });
  it('does not mistake ordinary words for sensitive ones', () => {
    expect(plan('Describe how you traced a bug on a mobile platform', { kind: 'textarea' }).draftable).toBe(true);
  });
});

describe('matchOption', () => {
  it('finds equivalents', () => {
    expect(matchOption(['Canada +1', 'United States +1', 'United States Minor Outlying Islands +1'], ['United States'])).toBe(1);
    expect(matchOption(['Select...', 'Yes, I am authorized', 'No'], ['Yes'])).toBe(1);
    expect(matchOption(["Associate's", "Bachelor's Degree"], ['Bachelor of Science', "Bachelor's"])).toBe(1);
  });
  it('refuses ambiguous matches', () => {
    expect(matchOption(['Yes, citizen', 'Yes, visa holder', 'No'], ['Yes'])).toBe(-1);
    expect(matchOption(['Not applicable', 'Notice'], ['No'])).toBe(-1);
    expect(matchOption(['West Virginia'], ['Virginia'])).toBe(-1);
  });
  it('picks graduation terms', () => expect(plan('Graduation Date', { kind: 'select', options: ['Fall 2027', 'Spring 2028', 'Fall 2028'] }).value).toBe('Spring 2028'));
});
