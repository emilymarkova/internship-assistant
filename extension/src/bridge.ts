import { CHANNEL, type Envelope, type ToDashboard, type ToExtension } from '@ia/shared/sync';

/** Relays messages between the connected dashboard page and the background worker. */
const flag = globalThis as unknown as { __dossierBridge?: boolean };
if (!flag.__dossierBridge) {
  flag.__dossierBridge = true;
  const relay = async (body: ToExtension) => {
    const reply = (await chrome.runtime.sendMessage({ bridge: body }).catch(() => null)) as ToDashboard | null;
    if (reply) window.postMessage({ channel: CHANNEL, to: 'dashboard', body: reply } satisfies Envelope<ToDashboard>, location.origin);
  };
  window.addEventListener('message', (e: MessageEvent<Envelope<ToExtension>>) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.channel !== CHANNEL || e.data.to !== 'extension') return;
    void relay(e.data.body);
  });
  void relay({ type: 'hello' });
}
