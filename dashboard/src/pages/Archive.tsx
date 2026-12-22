import { useState } from 'react';
import { list, newId, nowIso, type PastApplicationQA } from '@ia/shared';
import { useVault } from '../state/vault';
import { Area, Button, Editor, Empty, Input, Page, Tags } from '../ui';

interface QA { id: string; question: string; answer: string; tags: string; createdAt: string }
interface Form { company: string; role: string; jobUrl: string; jobDescription: string; ats: PastApplicationQA['ats']; qas: QA[]; existing: boolean }
const row = (): QA => ({ id: newId(), question: '', answer: '', tags: '', createdAt: nowIso() });
const blank = (): Form => ({ company: '', role: '', jobUrl: '', jobDescription: '', ats: '', qas: [row()], existing: false });

export function Archive() {
  const { vault, put, remove } = useVault();
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = vault.archive.filter((q) => { const t = [q.question, q.answer, q.company, q.role, q.jobDescription, ...q.tags].join(' ').toLowerCase(); return words.every((w) => t.includes(w)); });
  const edit = (p: Partial<Form>) => setForm((f) => ({ ...f!, ...p }));
  const editQA = (id: string, p: Partial<QA>) => edit({ qas: form!.qas.map((q) => (q.id === id ? { ...q, ...p } : q)) });
  const save = async () => {
    const { company, role, jobUrl, jobDescription, ats } = form!;
    for (const q of form!.qas) await put('archive', { id: q.id, question: q.question.trim(), answer: q.answer.trim(), company, role, jobUrl, jobDescription, ats, tags: list(q.tags), createdAt: q.createdAt, updatedAt: nowIso() });
  };
  return (
    <Page title="Past answers" intro="Real answers you've sent. Drafts reuse their substance and copy the way you write." action={<Button kind="primary" onClick={() => setForm(blank())}>Add application answers</Button>}>
      {!vault.archive.length ? <Empty title="No past answers yet"><p>Paste in questions and final answers from applications you've already sent. Even two or three make drafts sound noticeably more like you.</p></Empty> : (
        <>
          <input type="search" aria-label="Search past answers" placeholder="Search questions, answers, companies and job descriptions" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full rounded-md border border-line bg-surface px-3 py-2" />
          {!shown.length && <Empty title="Nothing matches"><p>Try fewer words.</p></Empty>}
          <ul className="divide-y divide-line border-y border-line empty:hidden">
            {shown.map((q) => (
              <li key={q.id} className="grid gap-2 py-5">
                <button className="max-w-prose text-left font-semibold hover:underline" onClick={() => setForm({ ...q, existing: true, qas: [{ ...q, tags: q.tags.join(', ') }] })}>{q.question}</button>
                <p className="max-w-prose whitespace-pre-wrap">{q.answer}</p>
                <p className="text-sm text-mute">{[q.role, q.company, new Date(q.createdAt).toLocaleDateString()].filter(Boolean).join(' · ')}</p>
                {q.jobDescription && <details className="text-sm text-mute"><summary>Job description</summary><p className="mt-2 max-w-prose whitespace-pre-wrap">{q.jobDescription}</p></details>}
                <Tags tags={q.tags} />
              </li>
            ))}
          </ul>
        </>
      )}
      {form && (
        <Editor title={form.existing ? 'Edit past answer' : 'Add application answers'} onClose={() => setForm(null)} onSave={save} onDelete={form.existing ? () => remove('archive', form.qas[0]!.id) : undefined}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Company" required value={form.company} onValue={(company) => edit({ company })} />
            <Input label="Role" value={form.role} onValue={(role) => edit({ role })} />
          </div>
          {form.qas.map((q, i) => (
            <fieldset key={q.id} className="grid gap-4 border-t border-line pt-4">
              <Area label={form.qas.length > 1 ? `Question ${i + 1}` : 'Question'} required rows={2} value={q.question} onValue={(question) => editQA(q.id, { question })} />
              <Area label="Your final answer" required rows={6} value={q.answer} onValue={(answer) => editQA(q.id, { answer })} />
              <Input label="Tags" hint="Separate with commas" value={q.tags} onValue={(tags) => editQA(q.id, { tags })} />
              {form.qas.length > 1 && <Button className="justify-self-start" onClick={() => edit({ qas: form.qas.filter((x) => x.id !== q.id) })}>Remove question</Button>}
            </fieldset>
          ))}
          {!form.existing && <Button className="justify-self-start" onClick={() => edit({ qas: [...form.qas, row()] })}>Add another question</Button>}
          <div className="grid gap-4 border-t border-line pt-4">
            <Input label="Posting link" type="url" value={form.jobUrl} onValue={(jobUrl) => edit({ jobUrl })} />
            <Area label="Job description" rows={6} value={form.jobDescription} onValue={(jobDescription) => edit({ jobDescription })} />
          </div>
        </Editor>
      )}
    </Page>
  );
}
