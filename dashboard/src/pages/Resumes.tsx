import { useRef, useState } from 'react';
import { newId, nowIso, type ResumeVersion } from '@ia/shared';
import { touch, useVault } from '../state/vault';
import { Area, Button, Editor, Empty, Input, ListInput, Notice, Page, Tags } from '../ui';

const MAX = 10 * 1024 * 1024;

export function Resumes() {
  const { vault, store, put, remove } = useVault();
  const picker = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<{ r: ResumeVersion; file?: File } | null>(null);
  const [error, setError] = useState('');
  const edit = (p: Partial<ResumeVersion>) => setEditing((e) => ({ ...e!, r: { ...e!.r, ...p } }));
  const isNew = !vault.resumes.some((r) => r.id === editing?.r.id);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.type !== 'application/pdf') return setError('Choose a PDF file.');
    if (f.size > MAX) return setError('That PDF is over 10 MB.');
    setError('');
    setEditing({ file: f, r: { id: newId(), name: f.name.replace(/\.pdf$/i, ''), fileName: f.name, size: f.size, notes: '', tags: [], updatedAt: nowIso() } });
  };
  const view = async (r: ResumeVersion) => {
    // Open the tab during the click so pop-up blockers allow it.
    const tab = window.open('', '_blank');
    const url = await store!.fileUrl(r.id).catch(() => null);
    if (url && tab) tab.location.href = url;
    else { tab?.close(); setError(`The PDF for "${r.name}" isn't stored on this device. Upload it again.`); }
  };

  return (
    <Page title="Resumes" intro="The extension suggests a version for each job from your notes and tags. You upload the file to the application yourself."
      action={<><input ref={picker} type="file" accept="application/pdf" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} /><Button kind="primary" onClick={() => picker.current!.click()}>Upload PDF</Button></>}>
      {error && <Notice tone="error">{error}</Notice>}
      {!vault.resumes.length ? <Empty title="No resumes yet"><p>Upload each tailored version and note when to use it, for example "Backend roles, leads with the library job".</p></Empty> : (
        <ul className="divide-y divide-line border-y border-line">
          {vault.resumes.map((r) => (
            <li key={r.id} className="grid gap-3 py-5 sm:grid-cols-[1fr_auto]">
              <div className="grid min-w-0 gap-2">
                <div><p className="font-semibold">{r.name}</p><p className="text-sm break-all text-mute">{r.fileName} · {Math.max(1, Math.round(r.size / 1024))} KB</p></div>
                {r.notes && <p className="max-w-prose">{r.notes}</p>}
                <Tags tags={r.tags} />
              </div>
              <div className="flex gap-2 self-start"><Button onClick={() => view(r)}>View</Button><Button onClick={() => setEditing({ r })}>Edit</Button></div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <Editor title={isNew ? 'Add resume' : 'Edit resume'} onClose={() => setEditing(null)}
          onSave={async () => { if (editing.file) await store!.putFile(editing.r.id, editing.file); await put('resumes', touch(editing.r)); }}
          onDelete={isNew ? undefined : async () => { await remove('resumes', editing.r.id); await store!.removeFile(editing.r.id); }}>
          <Input label="Name" required value={editing.r.name} onValue={(name) => edit({ name })} />
          <Area label="When to use it" value={editing.r.notes} onValue={(notes) => edit({ notes })} />
          <ListInput label="Tags" placeholder="backend, mobile" hint="Separate with commas" value={editing.r.tags} onValue={(tags) => edit({ tags })} />
        </Editor>
      )}
    </Page>
  );
}
