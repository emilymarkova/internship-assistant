import { useRef, useState } from 'react';
import { DEFAULT_MODELS, isVault, type LLMProviderId } from '@ia/shared';
import { envFirebase, parseFirebaseConfig } from '../state/settings';
import { useVault } from '../state/vault';
import { createLocalStore } from '../storage/local';
import { Area, Button, Input, Notice, Page, Section, Select } from '../ui';

export function Settings() {
  const { settings, updateSettings, vault, status, store, merge, firebase, userEmail, extension } = useVault();
  const [llm, setLlm] = useState(settings.llm);
  const [cfg, setCfg] = useState('');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const say = (text: string, bad = false) => setMsg({ text, bad });
  const config = settings.firebase ?? envFirebase;
  const address = `${location.origin}${location.pathname}`;

  const exportVault = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(vault, null, 2)], { type: 'application/json' }));
    a.download = `dossier-${new Date().toLocaleDateString('en-CA')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importVault = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data: unknown = JSON.parse(await f.text());
      if (!isVault(data)) throw new Error('not a vault');
      await merge(data);
      say('Imported. Entries with the same id were replaced; everything else was kept.');
    } catch { say('That file is not a Dossier export.', true); }
  };
  const copyLocalToCloud = async () => {
    try {
      const local = await createLocalStore();
      const v = await local.load();
      if (!v.profile.updatedAt && !v.experiences.length && !v.archive.length && !v.applications.length && !v.resumes.length) return say('This browser has no local data to copy.', true);
      for (const r of v.resumes) {
        const url = await local.fileUrl(r.id);
        if (url) { await store!.putFile(r.id, await (await fetch(url)).blob()); URL.revokeObjectURL(url); }
      }
      await merge(v);
      say('Copied this browser\'s data to Firebase.');
    } catch (e) { say(`Copy failed: ${(e as Error).message}`, true); }
  };

  return (
    <Page title="Settings">
      {msg && <Notice tone={msg.bad ? 'error' : 'plain'}>{msg.text}</Notice>}
      <Section title="Chrome extension" intro={extension.connected ? `Connected. Last synced ${extension.lastSync ? new Date(extension.lastSync).toLocaleString() : 'just now'}.` : 'Not connected.'}>
        <p>In the extension's Settings, paste this address and choose <b>Connect dashboard</b>. Changes here then reach the extension automatically while this page is open.</p>
        <div className="flex flex-wrap items-center gap-2"><code className="rounded-md border border-line bg-surface px-3 py-2 break-all">{address}</code><Button onClick={() => navigator.clipboard.writeText(address)}>Copy</Button></div>
      </Section>
      <Section title="Storage" intro="Local keeps everything in this browser. Firebase syncs across devices through a project you own.">
        <Select label="Where to keep your vault" className="max-w-xs" value={settings.mode} onValue={(mode) => (mode === 'firebase' && !config ? say('Paste your Firebase config first.', true) : updateSettings({ mode }))} options={[['local', 'This browser'], ['firebase', 'Firebase']]} />
        {settings.mode === 'firebase' && status === 'ready' && (
          <div className="flex flex-wrap items-center gap-2"><span className="text-mute">Signed in as {userEmail}</span><Button onClick={copyLocalToCloud}>Copy this browser's data to Firebase</Button><Button onClick={() => firebase?.signOut()}>Sign out</Button></div>
        )}
        <details open={!config}>
          <summary className="font-medium">{config ? `Firebase project: ${config.projectId}` : 'Connect a Firebase project'}</summary>
          <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); const c = parseFirebaseConfig(cfg); if (!c) return say('Could not find an apiKey and projectId in that text.', true); updateSettings({ firebase: c, mode: 'firebase' }); setCfg(''); say(`Using Firebase project ${c.projectId}.`); }}>
            <Area label="Firebase config" rows={6} placeholder={'const firebaseConfig = {\n  apiKey: "...",\n  projectId: "...",\n}'} hint="Paste the snippet from Firebase console, Project settings, Your apps." value={cfg} onValue={setCfg} />
            <Button type="submit" className="justify-self-start">Use this project</Button>
          </form>
        </details>
      </Section>
      <Section title="AI drafting" intro="Used by Try a draft on this site. The extension keeps its own copy of the key.">
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); updateSettings({ llm }); say('Drafting settings saved in this browser.'); }}>
          <Select label="Provider" className="max-w-xs" value={llm.provider} onValue={(provider: LLMProviderId) => setLlm({ provider, apiKey: '', model: '' })} options={[['anthropic', 'Claude (Anthropic)'], ['openai', 'OpenAI']]} />
          <Input label="API key" type="password" autoComplete="off" value={llm.apiKey} onValue={(apiKey) => setLlm({ ...llm, apiKey })} hint="Stored unencrypted in this browser and sent only to the provider. Use a key with a low spending limit." />
          <Input label="Model" placeholder={DEFAULT_MODELS[llm.provider]} hint="Leave blank for the default" className="max-w-xs" value={llm.model} onValue={(model) => setLlm({ ...llm, model })} />
          <Button type="submit" kind="primary" className="justify-self-start">Save drafting settings</Button>
        </form>
      </Section>
      {status === 'ready' && (
        <Section title="Backup" intro="Exports contain your personal details but not your API key or resume PDFs.">
          <div className="flex flex-wrap gap-2">
            <Button onClick={exportVault}>Export vault</Button>
            <input ref={file} type="file" accept="application/json" hidden onChange={(e) => { void importVault(e.target.files?.[0]); e.target.value = ''; }} />
            <Button onClick={() => file.current!.click()}>Import vault</Button>
          </div>
        </Section>
      )}
    </Page>
  );
}
