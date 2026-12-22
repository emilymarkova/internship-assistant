import { load, save } from './store';

const SCRIPT_ID = 'dossier-bridge';

/** Chrome match patterns ignore ports, so the background also checks the full URL prefix. */
function pattern(url: string, path = true): string {
  const u = new URL(url);
  return `${u.protocol}//${u.hostname}${path ? u.pathname : '/'}*`;
}

export function normalizeDashboardUrl(input: string): string {
  const u = new URL(/^https?:/.test(input) ? input : `https://${input}`);
  if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw new Error('Use an https:// address (or http://localhost while developing).');
  return `${u.origin}${u.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/')}`;
}

/** Must run from a click: Chrome only shows the permission prompt after a user gesture. */
export async function connectDashboard(input: string): Promise<string> {
  const url = normalizeDashboardUrl(input);
  const granted = await chrome.permissions.request({ origins: [pattern(url, false)] });
  if (!granted) throw new Error('Chrome needs access to that address to sync with it.');
  await save({ dashboardUrl: url });
  await registerBridge();
  return url;
}

/** Runs the bridge on the connected dashboard only. Re-run on install, since updates clear registrations. */
export async function registerBridge(): Promise<void> {
  const { dashboardUrl } = await load();
  await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] }).catch(() => {});
  if (!dashboardUrl) return;
  await chrome.scripting.registerContentScripts([{ id: SCRIPT_ID, js: ['bridge.js'], matches: [pattern(dashboardUrl)], runAt: 'document_start' }]);
  for (const t of await chrome.tabs.query({ url: pattern(dashboardUrl) })) {
    if (t.id && isDashboard(t.url, dashboardUrl)) await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['bridge.js'] }).catch(() => {});
  }
}

export const isDashboard = (url: string | undefined, dashboardUrl: string) => !!url && !!dashboardUrl && url.startsWith(dashboardUrl);
