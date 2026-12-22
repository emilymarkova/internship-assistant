import type { JobPosting, ScanResult } from '@ia/shared';
import type { PageRequest, PageResponse, Reply } from '../messages';

export class NoAccessError extends Error {}

export interface PageScan extends ScanResult { tabId: number; frameId: number }

export async function send<T extends PageRequest>(tabId: number, frameId: number, m: T): Promise<PageResponse[T['type']]> {
  const r = (await chrome.tabs.sendMessage(tabId, m, { frameId })) as Reply<PageResponse[T['type']]> | undefined;
  if (!r) throw new Error('The page did not respond. Reload it and scan again.');
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

/** Inject into every frame we may access, scan each, and pick the one holding the application. */
export async function scanTab(tabId: number): Promise<PageScan> {
  let frames: number[];
  try {
    frames = (await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] })).map((r) => r.frameId);
  } catch (e) {
    throw new NoAccessError(String((e as Error).message));
  }
  const scans = (await Promise.all(frames.map(async (frameId) => {
    try { return { ...(await send(tabId, frameId, { type: 'scan' })), tabId, frameId }; } catch { return null; }
  }))).filter((s): s is PageScan => !!s);
  if (!scans.length) throw new Error('Could not read this page. Reload it and scan again.');

  const score = (s: PageScan) => (s.fields.length ? s.fields.length + (s.ats === 'generic' ? 0 : 1000) : 0);
  const best = scans.reduce((a, b) => (score(b) > score(a) ? b : a));
  // An embedded form often lacks the posting; the company page around it has it.
  const top = scans.find((s) => s.frameId === 0);
  const fill = (k: keyof JobPosting) => best.job[k] || top?.job[k] || '';
  return { ...best, job: { title: fill('title'), company: fill('company'), description: longest(best.job.description, top?.job.description), url: best.job.url } };
}
const longest = (a: string, b = '') => (b.length > a.length ? b : a);
