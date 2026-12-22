import { useEffect, useRef, useState } from 'react';
import { newId, type EducationItem, type UserProfile, type YesNo } from '@ia/shared';
import { touch, useVault } from '../state/vault';
import { Area, Button, Input, ListInput, Page, Section, Select } from '../ui';

const YN: [YesNo, string][] = [['', 'Not answered'], ['yes', 'Yes'], ['no', 'No']];

export function Profile() {
  const { vault, put } = useVault();
  const [p, setP] = useState(vault.profile);
  const [state, setState] = useState<'idle' | 'dirty' | 'saved'>('idle');
  const pending = useRef<UserProfile | null>(null);
  const save = useRef(put);
  save.current = put;

  const flush = async () => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    try { await save.current('profile', touch(next)); setState('saved'); } catch { pending.current ??= next; setState('dirty'); }
  };
  useEffect(() => {
    if (state !== 'dirty') return;
    const t = setTimeout(flush, 600);
    return () => clearTimeout(t);
  }, [p, state]);
  // Leaving the page within the debounce window must not lose the last edit.
  useEffect(() => () => { void flush(); }, []);

  const set = (patch: Partial<UserProfile>) => { const n = { ...p, ...patch }; pending.current = n; setP(n); setState('dirty'); };
  const addr = (patch: Partial<UserProfile['address']>) => set({ address: { ...p.address, ...patch } });
  const link = (patch: Partial<UserProfile['links']>) => set({ links: { ...p.links, ...patch } });
  const auth = (patch: Partial<UserProfile['workAuthorization']>) => set({ workAuthorization: { ...p.workAuthorization, ...patch } });
  const edu = (id: string, patch: Partial<EducationItem>) => set({ education: p.education.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  const two = 'grid gap-4 sm:grid-cols-2';

  return (
    <Page title="Profile" intro="Used for exact matches. Anything left blank is flagged for you on the form." action={<p role="status" className="text-sm text-mute">{state === 'dirty' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Changes save as you type'}</p>}>
      <Section title="Contact">
        <div className={two}>
          <Input label="First name" autoComplete="given-name" value={p.firstName} onValue={(firstName) => set({ firstName })} />
          <Input label="Last name" autoComplete="family-name" value={p.lastName} onValue={(lastName) => set({ lastName })} />
          <Input label="Preferred name" hint="If it differs from your first name" value={p.preferredName} onValue={(preferredName) => set({ preferredName })} />
          <Input label="Email" type="email" autoComplete="email" value={p.email} onValue={(email) => set({ email })} />
          <Input label="Phone" type="tel" autoComplete="tel" value={p.phone} onValue={(phone) => set({ phone })} />
          <Select label="Phone type" value={p.phoneType} onValue={(phoneType) => set({ phoneType })} options={[['Mobile', 'Mobile'], ['Home', 'Home']]} />
        </div>
      </Section>
      <Section title="Address">
        <Input label="Street address" autoComplete="address-line1" value={p.address.line1} onValue={(line1) => addr({ line1 })} />
        <div className={two}>
          <Input label="City" value={p.address.city} onValue={(city) => addr({ city })} />
          <Input label="State or province" value={p.address.state} onValue={(state) => addr({ state })} />
          <Input label="Postal code" value={p.address.postalCode} onValue={(postalCode) => addr({ postalCode })} />
          <Input label="Country" placeholder="United States" value={p.address.country} onValue={(country) => addr({ country })} />
        </div>
      </Section>
      <Section title="Links">
        <div className={two}>
          <Input label="LinkedIn" type="url" value={p.links.linkedin} onValue={(linkedin) => link({ linkedin })} />
          <Input label="GitHub" type="url" value={p.links.github} onValue={(github) => link({ github })} />
          <Input label="Portfolio" type="url" value={p.links.portfolio} onValue={(portfolio) => link({ portfolio })} />
          <Input label="Another link" type="url" value={p.links.other} onValue={(other) => link({ other })} />
        </div>
      </Section>
      <Section title="Education" intro="Put your current school first.">
        {p.education.map((e, i) => (
          <fieldset key={e.id} className="grid gap-4 rounded-lg border border-line p-4">
            <legend className="px-1 text-sm font-medium">{e.school || `School ${i + 1}`}</legend>
            <div className={two}>
              <Input label="School" value={e.school} onValue={(school) => edu(e.id, { school })} />
              <Input label="Degree" placeholder="Bachelor of Science" value={e.degree} onValue={(degree) => edu(e.id, { degree })} />
              <Input label="Field of study" value={e.fieldOfStudy} onValue={(fieldOfStudy) => edu(e.id, { fieldOfStudy })} />
              <Input label="GPA" inputMode="decimal" value={e.gpa} onValue={(gpa) => edu(e.id, { gpa })} />
              <Input label="Start" type="month" placeholder="YYYY-MM" value={e.startDate} onValue={(startDate) => edu(e.id, { startDate })} />
              <Input label="End or expected end" type="month" placeholder="YYYY-MM" value={e.endDate} onValue={(endDate) => edu(e.id, { endDate })} />
            </div>
            <Button kind="danger" className="justify-self-start" onClick={() => set({ education: p.education.filter((x) => x.id !== e.id) })}>Remove school</Button>
          </fieldset>
        ))}
        <Button className="justify-self-start" onClick={() => set({ education: [...p.education, { id: newId(), school: '', degree: '', fieldOfStudy: '', gpa: '', startDate: '', endDate: '' }] })}>Add school</Button>
        <Input label="Graduation date" type="month" placeholder="YYYY-MM" hint="Leave blank to use your first school's end date" className="max-w-xs" value={p.graduationDate} onValue={(graduationDate) => set({ graduationDate })} />
      </Section>
      <Section title="Work authorization" intro="Questions about any other country are left for you to answer.">
        <ListInput label="Countries where you may work now" placeholder="United States" hint="Separate with commas" value={p.workAuthorization.authorizedCountries} onValue={(authorizedCountries) => auth({ authorizedCountries })} />
        <Select label="Will you need visa sponsorship there, now or in the future?" className="max-w-xs" value={p.workAuthorization.requiresSponsorship} onValue={(requiresSponsorship) => auth({ requiresSponsorship })} options={YN} />
        <Input label="Notes to yourself" hint="Never sent anywhere" value={p.workAuthorization.notes} onValue={(notes) => auth({ notes })} />
      </Section>
      <Section title="Location">
        <ListInput label="Preferred locations" placeholder="Chicago, Remote" value={p.locationPreferences} onValue={(locationPreferences) => set({ locationPreferences })} />
        <Select label="Willing to relocate?" className="max-w-xs" value={p.willingToRelocate} onValue={(willingToRelocate) => set({ willingToRelocate })} options={YN} />
      </Section>
      <Section title="For drafting">
        <ListInput label="Skills" placeholder="TypeScript, Go, PostgreSQL" value={p.skills} onValue={(skills) => set({ skills })} />
        <Area label="How you write" placeholder="Short, direct sentences. Contractions are fine. I like opening with the problem." value={p.writingStyle} onValue={(writingStyle) => set({ writingStyle })} hint="Your past answers teach the AI your voice. Use this for anything they don't show." />
      </Section>
    </Page>
  );
}
