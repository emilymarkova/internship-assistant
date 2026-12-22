import { useState } from 'react';
import { Link } from 'react-router-dom';
import { APPLICATION_STATUSES, newId, nowIso, sampleVault, type ApplicationRecord, type ApplicationStatus, type ATSType } from '@ia/shared';
import { touch, useVault } from '../state/vault';
import { Area, Button, Editor, Empty, Input, Page, Select } from '../ui';

const ATS: Record<ATSType, string> = { greenhouse: 'Greenhouse', workday: 'Workday', generic: 'Other' };
const today = () => new Date().toLocaleDateString('en-CA');
const blank = (): ApplicationRecord => ({ id: newId(), company: '', role: '', ats: 'generic', url: '', status: 'Submitted', date: today(), resumeId: '', contextUsed: [], notes: '', updatedAt: nowIso() });

export function Tracker() {
  const { vault, put, remove, merge } = useVault();
  const [filter, setFilter] = useState<ApplicationStatus | null>(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<ApplicationRecord | null>(null);
  const all = vault.applications;
  const q = query.trim().toLowerCase();
  const shown = all.filter((a) => (!filter || a.status === filter) && (!q || `${a.company} ${a.role} ${a.notes}`.toLowerCase().includes(q))).sort((a, b) => b.date.localeCompare(a.date));
  const resume = (id: string) => vault.resumes.find((r) => r.id === id)?.name;
  const edit = (p: Partial<ApplicationRecord>) => setEditing((e) => ({ ...e!, ...p }));
  const isNew = !all.some((a) => a.id === editing?.id);
  const fresh = !all.length && !vault.profile.firstName && !vault.experiences.length;

  return (
    <Page title="Applications" action={!fresh && <Button kind="primary" onClick={() => setEditing(blank())}>Add application</Button>}>
      {fresh ? (
        <Empty title="Start with your profile">
          <p>Dossier fills applications from what you store here: your details, your projects and the answers you've already written. The more you add, the less you retype.</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/profile" className="rounded-md bg-accent px-3.5 py-2 font-semibold text-on-accent">Fill in your profile</Link>
            <Button onClick={() => merge(sampleVault())}>Load sample data</Button>
          </div>
        </Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button aria-pressed={!filter} onClick={() => setFilter(null)} className={pill(!filter)}>All <b className="tabular-nums">{all.length}</b></button>
            {APPLICATION_STATUSES.map((s) => (
              <button key={s} aria-pressed={filter === s} onClick={() => setFilter(filter === s ? null : s)} className={pill(filter === s)}>{s} <b className="tabular-nums">{all.filter((a) => a.status === s).length}</b></button>
            ))}
            <input type="search" aria-label="Search applications" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full rounded-md border border-line bg-surface px-3 py-1.5 sm:ml-auto sm:w-52" />
          </div>
          {!shown.length ? (
            <Empty title={all.length ? 'Nothing matches' : 'No applications yet'}><p>{all.length ? 'Clear the search or pick another status.' : 'Prefill one with the extension and it appears here, or add one by hand.'}</p></Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {shown.map((a) => (
                <li key={a.id} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[1fr_auto] sm:items-start">
                  <div className="min-w-0">
                    <button className="text-left font-semibold hover:underline" onClick={() => setEditing(a)}>{a.role || 'Untitled role'}</button>
                    <p>{a.company}</p>
                    <p className="text-sm text-mute">
                      {[a.date, ATS[a.ats], resume(a.resumeId)].filter(Boolean).join(' · ')}
                      {/^https?:/.test(a.url) && <> · <a className="text-accent underline" href={a.url} target="_blank" rel="noreferrer">Posting</a></>}
                    </p>
                    {a.contextUsed.length > 0 && <p className="mt-1 text-sm text-mute">Used: {a.contextUsed.map((c) => c.label).join('; ')}</p>}
                  </div>
                  <select aria-label={`Status of ${a.role} at ${a.company}`} value={a.status} onChange={(e) => put('applications', touch({ ...a, status: e.target.value as ApplicationStatus }))}
                    className="justify-self-start rounded-md border border-line bg-surface px-2.5 py-1.5">{APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {editing && (
        <Editor title={isNew ? 'Add application' : 'Edit application'} onClose={() => setEditing(null)} onSave={() => put('applications', touch(editing))} onDelete={isNew ? undefined : () => remove('applications', editing.id)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Company" required value={editing.company} onValue={(company) => edit({ company })} />
            <Input label="Role" required value={editing.role} onValue={(role) => edit({ role })} />
            <Select label="Status" value={editing.status} onValue={(status) => edit({ status })} options={APPLICATION_STATUSES.map((s) => [s, s] as const)} />
            <Input label="Date" type="date" required value={editing.date} onValue={(date) => edit({ date })} />
            <Select label="Application system" value={editing.ats} onValue={(ats) => edit({ ats })} options={Object.entries(ATS) as [ATSType, string][]} />
            <Select label="Resume used" value={editing.resumeId} onValue={(resumeId) => edit({ resumeId })} options={[['', 'Not recorded'], ...vault.resumes.map((r) => [r.id, r.name] as const)]} />
          </div>
          <Input label="Posting link" type="url" value={editing.url} onValue={(url) => edit({ url })} />
          <Area label="Notes" value={editing.notes} onValue={(notes) => edit({ notes })} />
          {editing.contextUsed.length > 0 && <div><p className="text-sm font-medium">Context used in drafts</p><ul className="list-disc pl-5 text-mute">{editing.contextUsed.map((c) => <li key={c.type + c.id}>{c.label}</li>)}</ul></div>}
        </Editor>
      )}
    </Page>
  );
}
const pill = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? 'border-accent bg-accent/10 text-accent' : 'border-line text-mute hover:border-mute'}`;
