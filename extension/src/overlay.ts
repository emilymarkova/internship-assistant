import type { PrefillStatus } from '@ia/shared';

const LABEL: Record<PrefillStatus, string> = { exact: 'Exact match', 'ai-draft': 'AI draft', 'needs-input': 'Needs input' };

const CSS = `
:host { all: initial; }
.frame { position: fixed; border-radius: 6px; pointer-events: none; box-sizing: border-box; border: 2px solid var(--c); z-index: 2147483000; }
.frame[data-s="needs-input"] { border-style: dashed; }
.tag { position: absolute; right: 8px; top: -9px; font: 600 10px/16px system-ui, sans-serif; padding: 0 6px; border-radius: 8px; background: var(--c); color: #fff; white-space: nowrap; }
.frame[data-s="exact"] { --c: #1a7f4b; } .frame[data-s="ai-draft"] { --c: #a15c00; } .frame[data-s="needs-input"] { --c: #c0362c; }
.flash { animation: flash 1.2s ease-out; }
@keyframes flash { 0%, 40% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--c) 35%, transparent); } 100% { box-shadow: none; } }
@media (prefers-reduced-motion: reduce) { .flash { animation: none; } }`;

/**
 * Draws review borders in one shadow-root layer instead of styling the page's own
 * elements, so the site's CSS and React tree are untouched.
 */
export class Overlay {
  private root: ShadowRoot;
  private items = new Map<string, { box: () => HTMLElement | null; el: HTMLElement }>();
  private queued = false;

  constructor(private doc: Document) {
    const host = doc.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.dataset.dossierOverlay = '';
    this.root = host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = CSS;
    this.root.append(style);
    doc.documentElement.append(host);
    const q = () => this.queue();
    doc.addEventListener('scroll', q, { capture: true, passive: true });
    window.addEventListener('resize', q, { passive: true });
    // Layout also shifts without scroll or resize, e.g. when a section expands.
    setInterval(() => { if (this.items.size && !doc.hidden) q(); }, 400);
  }

  set(id: string, status: PrefillStatus, box: () => HTMLElement | null): void {
    let item = this.items.get(id);
    if (!item) {
      const el = this.doc.createElement('div');
      el.className = 'frame';
      const tag = this.doc.createElement('span');
      tag.className = 'tag';
      el.append(tag);
      this.root.append(el);
      item = { box, el };
      this.items.set(id, item);
    }
    item.box = box;
    item.el.dataset.s = status;
    item.el.firstElementChild!.textContent = LABEL[status];
    this.queue();
  }

  clear(): void {
    for (const { el } of this.items.values()) el.remove();
    this.items.clear();
  }

  flash(id: string): void {
    const el = this.items.get(id)?.el;
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  private queue(): void {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => { this.queued = false; this.layout(); });
  }

  private layout(): void {
    for (const { box, el } of this.items.values()) {
      const r = box()?.getBoundingClientRect();
      const show = !!r && r.width > 0 && r.height > 0;
      el.style.display = show ? '' : 'none';
      if (show) Object.assign(el.style, { left: `${r.left - 3}px`, top: `${r.top - 3}px`, width: `${r.width + 6}px`, height: `${r.height + 6}px` });
    }
  }
}
