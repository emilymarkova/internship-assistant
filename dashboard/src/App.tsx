import { useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Archive } from './pages/Archive';
import { DraftLab } from './pages/DraftLab';
import { Experience } from './pages/Experience';
import { Profile } from './pages/Profile';
import { Resumes } from './pages/Resumes';
import { Settings } from './pages/Settings';
import { Tracker } from './pages/Tracker';
import { useVault } from './state/vault';
import { Button, Input, Notice, Page } from './ui';

const NAV = [['/', 'Applications'], ['/profile', 'Profile'], ['/experience', 'Experience'], ['/resumes', 'Resumes'], ['/archive', 'Past answers'], ['/draft', 'Try a draft'], ['/settings', 'Settings']] as const;

export function App() {
  const { status, error, dismissError, store, userEmail, extension } = useVault();
  const gated = (el: React.ReactNode) => (status === 'ready' ? el : status === 'signed-out' ? <SignIn /> : status === 'loading' ? <p role="status" className="p-8 text-mute">Opening your vault…</p>
    : <Page title="Your vault didn't open" intro="Check the storage settings, then reload."><NavLink className="text-accent underline" to="/settings">Go to Settings</NavLink></Page>);
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[14rem_1fr]">
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:border-r md:border-b-0">
        <div className="flex items-center gap-2.5 px-4 pt-4 md:px-5 md:pt-6"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-7" /><span className="text-lg font-semibold">Dossier</span></div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 py-3 md:mt-3 md:flex-col">
          {NAV.map(([to, label]) => (
            <NavLink key={to} to={to} end className={({ isActive }) => `rounded-md px-2.5 py-1.5 whitespace-nowrap ${isActive ? 'bg-accent/10 font-semibold text-accent' : 'text-mute hover:text-ink'}`}>{label}</NavLink>
          ))}
        </nav>
        <p className="hidden px-5 pb-5 text-sm text-mute md:mt-auto md:block">
          {store?.mode === 'firebase' ? `Synced as ${userEmail}` : 'Saved in this browser only'}<br />
          {extension.connected ? 'Extension connected' : 'Extension not connected'}
        </p>
      </aside>
      <main className="min-w-0">
        {error && <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-8"><Notice tone="error"><span className="flex items-start justify-between gap-4">{error}<button className="underline" onClick={dismissError}>Dismiss</button></span></Notice></div>}
        <Routes>
          <Route path="/" element={gated(<Tracker />)} />
          <Route path="/profile" element={gated(<Profile />)} />
          <Route path="/experience" element={gated(<Experience />)} />
          <Route path="/resumes" element={gated(<Resumes />)} />
          <Route path="/archive" element={gated(<Archive />)} />
          <Route path="/draft" element={gated(<DraftLab />)} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function SignIn() {
  const { firebase } = useVault();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const run = (f: () => Promise<void> | undefined) => async () => { setError(''); try { await f(); } catch (e) { setError((e as Error).message); } };
  return (
    <Page title="Sign in to your vault" intro="Your data is stored in your own Firebase project.">
      <form className="grid max-w-sm gap-4" onSubmit={(e) => { e.preventDefault(); void run(() => firebase?.signInEmail(email, password, false))(); }}>
        <Button onClick={run(() => firebase?.signInGoogle())}>Continue with Google</Button>
        <Input label="Email" type="email" autoComplete="email" required value={email} onValue={setEmail} />
        <Input label="Password" type="password" autoComplete="current-password" required minLength={6} value={password} onValue={setPassword} />
        <div className="flex gap-2"><Button type="submit" kind="primary">Sign in</Button><Button onClick={run(() => firebase?.signInEmail(email, password, true))}>Create account</Button></div>
        {error && <Notice tone="error">{error}</Notice>}
      </form>
    </Page>
  );
}
