import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './App';
import { VaultProvider } from './state/vault';
import './styles.css';

// HashRouter: GitHub Pages has no SPA rewrite, so /archive would 404 on refresh. #/archive doesn't.
createRoot(document.getElementById('root')!).render(
  <StrictMode><HashRouter><VaultProvider><App /></VaultProvider></HashRouter></StrictMode>,
);
