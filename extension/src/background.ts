import { isVault, nowIso, type ToDashboard, type ToExtension } from '@ia/shared';
import { isDashboard, registerBridge } from './dashboard-link';
import type { BackgroundEvent } from './messages';
import { ackOutbox, load, save } from './store';

const lockStorage = () => chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
void lockStorage();
chrome.runtime.onInstalled.addListener(() => void registerBridge());
chrome.runtime.onStartup.addListener(() => void registerBridge());

// Opening from the toolbar (rather than openPanelOnActionClick) grants activeTab for the
// current page, which is what lets the generic adapter run without access to every site.
chrome.action.onClicked.addListener((tab) => {
  if (!tab.id) return;
  void chrome.sidePanel.open({ tabId: tab.id });
  void chrome.runtime.sendMessage({ type: 'toolbar-clicked', tabId: tab.id } satisfies BackgroundEvent).catch(() => {});
});

async function onBridge(m: ToExtension, senderUrl: string | undefined): Promise<ToDashboard | null> {
  const s = await load();
  if (!isDashboard(senderUrl, s.dashboardUrl)) return null;
  switch (m.type) {
    case 'hello':
      return { type: 'ready', outbox: s.outbox, lastSync: s.lastSync };
    case 'push-vault': {
      if (!isVault(m.vault)) return null;
      const lastSync = nowIso();
      await save({ vault: m.vault, lastSync });
      return { type: 'vault-saved', lastSync };
    }
    case 'ack-outbox':
      await ackOutbox(m.stamps);
      return null;
  }
}

chrome.runtime.onMessage.addListener((m: { bridge?: ToExtension }, sender, reply) => {
  if (!m?.bridge || sender.id !== chrome.runtime.id) return;
  void onBridge(m.bridge, sender.url).then(reply, () => reply(null));
  return true;
});
