import { useState } from 'react';
import { byRecency, lines, newId, nowIso, type ExperienceItem, type ExperienceKind } from '@ia/shared';
import { touch, useVault } from '../state/vault';
import { Area, Button, Editor, Empty, Input, ListInput, monthRange, Page, Select, Tags } from '../ui';

const KINDS: [ExperienceKind, string][] = [['work', 'Work'], ['project', 'Project'], ['leadership', 'Leadership'], ['research', 'Research'], ['volunteer', 'Volunteering']];
const blank = (): ExperienceItem => ({ id: newId(), kind: 'project', title: '', organization: '', location: '', startDate: '', endDate: '', current: false, url: '', summary: '', bullets: [], tags: [], updatedAt: nowIso() });

export function Experience() {
  const { vault, put, remove } = useVault();
  const [tag, setTag] = useState('');
  const [editing, setEditing] = useState<ExperienceItem | null>(null);
  const [bullets, setBullets] = useState('');
  const open = (e: ExperienceItem) => { setEditing(e); setBullets(e.bullets.join('\n')); };
  const edit = (p: Partial<ExperienceItem>) => setEditing((e) => ({ ...e!, ...p }));
  const tags = [...new Set(vault.experiences.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b));
  const shown = vault.experiences.filter((e) => !tag || e.tags.includes(tag)).sort(byRecency);
  const isNew = !vault.experiences.some((e) => e.id === editing?.id);

  return (
    <Page title="Experience and projects" intro="Each draft uses the few entries that best fit the job. Tags and concrete detail make those picks better." action={<Button kind="primary" onClick={() => open(blank())}>Add entry</Button>}>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by tag">
          {tags.map((t) => <button key={t} aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)} className={`rounded-full border px-3 py-1 text-sm ${tag === t ? 'border-accent bg-accent/10 text-accent' : 'border-line text-mute hover:border-mute'}`}>{t}</button>)}
        </div>
      )}
      {!vault.experiences.length ? <Empty title="No entries yet"><p>Add jobs, projects, clubs and research. Write down what was hard and what changed because of you: that is what makes a draft specific.</p></Empty> : (
        <ul className="divide-y divide-line border-y border-line">
          {shown.map((e) => (
            <li key={e.id} className="grid gap-x-8 gap-y-2 py-5 md:grid-cols-[1fr_11rem]">
              <div className="grid min-w-0 gap-2">
                <div><button className="text-left font-semibold hover:underline" onClick={() => open(e)}>{e.title}</button>{e.organization && <p>{e.organization}</p>}</div>
                {e.summary && <p className="max-w-prose text-mute">{e.summary}</p>}
                {e.bullets.length > 0 && <ul className="max-w-prose list-disc pl-5 text-mute">{e.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
                <Tags tags={e.tags} />
              </div>
              <p className="order-first text-sm text-mute md:order-none md:text-right">{KINDS.find(([k]) => k === e.kind)![1]}<br />{monthRange(e.startDate, e.endDate, e.current)}</p>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <Editor title={isNew ? 'Add entry' : 'Edit entry'} onClose={() => setEditing(null)} onDelete={isNew ? undefined : () => remove('experiences', editing.id)}
          onSave={() => put('experiences', touch({ ...editing, endDate: editing.current ? '' : editing.endDate, bullets: lines(bullets) }))}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type" value={editing.kind} onValue={(kind) => edit({ kind })} options={KINDS} />
            <Input label={editing.kind === 'project' ? 'Project name' : 'Title'} required value={editing.title} onValue={(title) => edit({ title })} />
            <Input label="Organization" value={editing.organization} onValue={(organization) => edit({ organization })} />
            <Input label="Location" value={editing.location} onValue={(location) => edit({ location })} />
            <Input label="Start" type="month" placeholder="YYYY-MM" value={editing.startDate} onValue={(startDate) => edit({ startDate })} />
            <Input label="End" type="month" placeholder="YYYY-MM" disabled={editing.current} value={editing.current ? '' : editing.endDate} onValue={(endDate) => edit({ endDate })} />
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={editing.current} onChange={(e) => edit({ current: e.target.checked })} /> I still do this</label>
          <Area label="Summary" rows={2} value={editing.summary} onValue={(summary) => edit({ summary })} />
          <Area label="Bullets" rows={6} hint="One per line. Include decisions, obstacles and results." value={bullets} onValue={setBullets} />
          <ListInput label="Tags" placeholder="full-stack, backend, mobile, leadership" hint="Separate with commas" value={editing.tags} onValue={(t) => edit({ tags: t })} />
          <Input label="Link" type="url" value={editing.url} onValue={(url) => edit({ url })} />
        </Editor>
      )}
    </Page>
  );
}
