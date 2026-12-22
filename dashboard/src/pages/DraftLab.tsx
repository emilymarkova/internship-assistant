import { useState } from 'react';
import { Link } from 'react-router-dom';
import { draftAnswer, newId, nowIso, type PrefillResult } from '@ia/shared';
import { useVault } from '../state/vault';
import { Area, Button, Input, Notice, Page } from '../ui';

export function DraftLab() {
  const { vault, settings, put } = useVault();
  const [f, setF] = useState({ company: '', role: '', jd: '', question: '', limit: '' });
  const [result, setResult] = useState<PrefillResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const run = async () => {
    setBusy(true); setSaved(false); setError('');
    try {
      const { createLLM } = await import('@ia/shared/llm');
      setResult(await draftAnswer(
        { id: 'lab', label: f.question, kind: 'textarea', required: false, currentValue: '', hints: [], maxLength: Number(f.limit) || undefined },
        { title: f.role, company: f.company, description: f.jd, url: '' }, vault, createLLM(settings.llm), { previousDraft: result?.value || undefined }));
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const save = async () => {
    await put('archive', { id: newId(), question: f.question, answer: result!.value, company: f.company, role: f.role, jobDescription: f.jd, jobUrl: '', ats: '', tags: [], createdAt: nowIso(), updatedAt: nowIso() });
    setSaved(true);
  };
  return (
    <Page title="Try a draft" intro="The same drafting the extension uses, for checking your context or answering a question that isn't in a form.">
      {!settings.llm.apiKey && <Notice>No API key yet, so this only reuses close matches from your past answers. <Link className="text-accent underline" to="/settings">Add a key</Link></Notice>}
      <div className="grid gap-8 lg:grid-cols-2">
        <form className="grid content-start gap-4" onSubmit={(e) => { e.preventDefault(); void run(); }}>
          <div className="grid gap-4 sm:grid-cols-2"><Input label="Company" value={f.company} onValue={(company) => set({ company })} /><Input label="Role" value={f.role} onValue={(role) => set({ role })} /></div>
          <Area label="Job description" rows={8} value={f.jd} onValue={(jd) => set({ jd })} />
          <Area label="Question" required rows={2} value={f.question} onValue={(question) => { set({ question }); setResult(null); }} />
          <Input label="Character limit" type="number" min={1} className="max-w-40" value={f.limit} onValue={(limit) => set({ limit })} />
          <Button type="submit" kind="primary" className="justify-self-start" disabled={busy}>{busy ? 'Drafting…' : result?.value ? 'Write a different draft' : 'Write draft'}</Button>
        </form>
        <div className="grid content-start gap-3" aria-live="polite">
          {error && <Notice tone="error">{error}</Notice>}
          {!result && !error && <p className="text-mute">Your draft appears here.</p>}
          {result && !result.value && <Notice>{result.reason}</Notice>}
          {result?.value && (
            <>
              <Area label="Draft" rows={12} value={result.value} onValue={(value) => { setSaved(false); setResult({ ...result, value }); }} />
              <p className={result.status === 'ai-draft' ? 'text-draft' : 'text-need'}>{result.reason}</p>
              {result.contextUsed.length > 0 && <p className="text-sm text-mute">Drew on {result.contextUsed.map((c) => c.label).join('; ')}</p>}
              <div className="flex flex-wrap gap-2"><Button onClick={() => navigator.clipboard.writeText(result.value)}>Copy</Button><Button onClick={save} disabled={saved}>{saved ? 'Saved to past answers' : 'Save to past answers'}</Button></div>
            </>
          )}
        </div>
      </div>
    </Page>
  );
}
