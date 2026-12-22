import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { PrefillStatus, SectionKind } from '@ia/shared';
import type { BackgroundEvent } from '../messages';
import { FieldRow } from './FieldRow';
import { JobCard } from './JobCard';
import { Session } from './session';
import { Settings } from './Settings';

const ATS_NAME = { greenhouse: 'Greenhouse', workday: 'Workday', generic: 'Generic form' } as const;
export const STATUS: Record<PrefillStatus, string> = { exact: 'Exact match', 'ai-draft': 'AI draft', 'needs-input': 'Needs input' };
const ORDER: PrefillStatus[] = ['needs-input', 'ai-draft', 'exact'];
const ROWS: Record<SectionKind, string> = { work: 'work experience', education: 'education', website: 'website' };

async function activeTabId(): Promise<number> {
  const fixed = new URLSearchParams(location.search).get('tabId'); // Used by the e2e tests, where the panel is a tab.
  if (fixed) return Number(fixed);
  return (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id ?? 0;
}

export function App() {
  const session = useMemo(() => new Session(), []);
  const s = useSyncExternalStore(session.subscribe, session.snapshot);
  const [view, setView] = useState<'fields' | 'settings'>('fields');
  const [filter, setFilter] = useState<PrefillStatus | null>(null);
  const [overwrite, setOverwrite] = useState(false);

  useEffect(() => {
    const rescan = async () => { const id = await activeTabId(); if (id) void session.scan(id); };
    const onActivated = () => void rescan();
    const onUpdated = (id: number, info: { status?: string }) => { if (id === session.tabId && info.status === 'complete') void rescan(); };
    const onMessage = (m: BackgroundEvent) => { if (m?.type === 'toolbar-clicked') void session.scan(m.tabId); };
    const onStorage = (c: object) => { if ('vault' in c || 'llm' in c) void session.refreshSettings(); };
    void rescan();
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.runtime.onMessage.addListener(onMessage);
    chrome.storage.local.onChanged.addListener(onStorage);
    return () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.runtime.onMessage.removeListener(onMessage);
      chrome.storage.local.onChanged.removeListener(onStorage);
    };
  }, [session]);

  const fields = s.scan?.fields ?? [];
  const count = (k: PrefillStatus) => fields.filter((f) => s.results[f.id]?.status === k).length;
  const hasProfile = !!s.vault?.profile.firstName;

  return (
    <>
      <header>
        <strong>Dossier</strong>
        {s.scan && view === 'fields' && <span className="ats">{ATS_NAME[s.scan.ats]}</span>}
        <button className="link" onClick={() => setView(view === 'fields' ? 'settings' : 'fields')}>{view === 'fields' ? 'Settings' : 'Back to fields'}</button>
      </header>

      {view === 'settings' ? <Settings vault={s.vault} /> : (
        <main>
          {s.phase === 'scanning' && <p className="note" role="status">Reading this page…</p>}
          {s.phase === 'no-access' && (
            <section className="note">
              <p>Dossier can't see this page yet. Click its toolbar icon while this tab is open to allow it here.</p>
              <button onClick={async () => { if (await chrome.permissions.request({ origins: ['https://*/*'] })) void session.scan(); }}>Allow on every site</button>
            </section>
          )}
          {s.error && <p className="note error" role="alert">{s.error}</p>}
          {s.phase === 'error' && <button onClick={() => session.scan()}>Scan again</button>}

          {s.phase === 'ready' && s.vault && (
            <>
              <JobCard session={session} state={s} />
              {!hasProfile && <p className="note error">Your profile is empty. Connect your dashboard in <button className="link" onClick={() => setView('settings')}>Settings</button>, then scan again.</p>}

              <div className="bar">
                {s.scan!.step && <p className="step">{s.scan!.step}</p>}
                <div className="row">
                  <button className="primary" disabled={!!s.busy || !fields.length || !hasProfile} onClick={() => session.prefill(overwrite)}>
                    {s.busy === 'prefill' ? (s.drafting.size ? `Drafting ${s.drafting.size}…` : 'Prefilling…') : 'Prefill this step'}
                  </button>
                  <button disabled={!!s.busy} onClick={() => session.scan()}>Re-scan Current Step</button>
                </div>
                <label className="check"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} /> Replace values already on the page</label>
                {s.missingRows.length > 0 && (
                  <button disabled={!!s.busy} onClick={() => session.addRows()}>
                    {s.busy === 'rows' ? 'Adding rows…' : `Add ${s.missingRows.map((r) => `${r.want - r.have} ${ROWS[r.kind]}`).join(', ')} ${s.missingRows.reduce((n, r) => n + r.want - r.have, 0) === 1 ? 'row' : 'rows'}`}
                  </button>
                )}
              </div>

              {fields.length ? (
                <>
                  <div className="filters" role="group" aria-label="Filter fields by status">
                    {ORDER.map((k) => (
                      <button key={k} data-s={k} aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)}><b>{count(k)}</b> {STATUS[k]}</button>
                    ))}
                  </div>
                  <ul className="fields">
                    {fields.filter((f) => s.results[f.id] && (!filter || s.results[f.id]!.status === filter)).map((f) => (
                      <FieldRow key={f.id} field={f} result={s.results[f.id]!} session={session} state={s} />
                    ))}
                  </ul>
                </>
              ) : <p className="note">No application fields on this step. If the form is behind an Apply button or a sign-in, open it yourself and then re-scan.</p>}
            </>
          )}
        </main>
      )}
    </>
  );
}
