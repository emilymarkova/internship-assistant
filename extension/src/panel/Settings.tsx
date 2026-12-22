import { useEffect, useState } from 'react';
import { DEFAULT_MODELS, defaultLLMSettings, isVault, nowIso, type LLMProviderId, type VaultSnapshot } from '@ia/shared';
import { connectDashboard } from '../dashboard-link';
import { load, save } from '../store';

export function Settings({ vault }: { vault: VaultSnapshot | null }) {
  const [llm, setLlm] = useState(defaultLLMSettings);
  const [url, setUrl] = useState('');
  const [lastSync, setLastSync] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const read = () => load().then((s) => { setLlm(s.llm); setUrl((u) => u || s.dashboardUrl); setLastSync(s.lastSync); });
    void read();
    const on = (c: object) => { if ('lastSync' in c) void read(); };
    chrome.storage.local.onChanged.addListener(on);
    return () => chrome.storage.local.onChanged.removeListener(on);
  }, []);

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data: unknown = JSON.parse(await f.text());
      if (!isVault(data)) throw new Error();
      await save({ vault: data, lastSync: nowIso() });
      setMsg('Vault imported.');
    } catch { setMsg('That file is not a Dossier export.'); }
  };

  return (
    <main className="settings">
      {msg && <p className="note" role="status">{msg}</p>}
      <section>
        <h2>Dashboard</h2>
        <p>Your profile, experiences and archive come from the dashboard. New answers and applications go back when you next open it.</p>
        <form onSubmit={async (e) => { e.preventDefault(); try { setUrl(await connectDashboard(url)); setMsg('Connected. Open or reload the dashboard to sync.'); } catch (err) { setMsg((err as Error).message); } }}>
          <label>Dashboard address<input value={url} placeholder="https://you.github.io/internship-assistant/" onChange={(e) => setUrl(e.target.value)} required /></label>
          <button className="primary">Connect dashboard</button>
        </form>
        <p className="reason">{lastSync ? `Last synced ${new Date(lastSync).toLocaleString()}: ${vault?.experiences.length ?? 0} experiences, ${vault?.archive.length ?? 0} past answers.` : 'Not synced yet.'}</p>
        <label>Or import an exported vault file<input type="file" accept="application/json" onChange={(e) => importFile(e.target.files?.[0])} /></label>
      </section>
      <section>
        <h2>AI drafting</h2>
        <p>Without a key, Dossier fills exact matches and reuses past answers only.</p>
        <form onSubmit={async (e) => { e.preventDefault(); await save({ llm }); setMsg('Drafting settings saved.'); }}>
          <label>Provider
            <select value={llm.provider} onChange={(e) => setLlm({ provider: e.target.value as LLMProviderId, apiKey: '', model: '' })}>
              <option value="anthropic">Claude (Anthropic)</option>
              <option value="openai">OpenAI</option>
            </select>
          </label>
          <label>API key<input type="password" autoComplete="off" value={llm.apiKey} onChange={(e) => setLlm({ ...llm, apiKey: e.target.value })} /></label>
          <label>Model<input value={llm.model} placeholder={DEFAULT_MODELS[llm.provider]} onChange={(e) => setLlm({ ...llm, model: e.target.value })} /></label>
          <button className="primary">Save drafting settings</button>
        </form>
        <p className="reason">The key stays in this browser, unencrypted, and is sent only to the provider you chose. Use a key with a low spending limit. Questions, job descriptions, experiences and past answers are sent when drafting; contact details, work authorization and EEO answers are not.</p>
      </section>
    </main>
  );
}
