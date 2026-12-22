import type { FillOutcome, PrefillStatus, ScanResult, SectionKind } from '@ia/shared';

/** Side panel -> content script. There is deliberately no message that submits or advances a form. */
export type PageRequest =
  | { type: 'scan' }
  | { type: 'fill'; items: { fieldId: string; values: string[] }[] }
  | { type: 'mark'; items: { fieldId: string; status: PrefillStatus }[] }
  | { type: 'reveal'; fieldId: string }
  | { type: 'ensure-rows'; kind: SectionKind; count: number };

export interface PageResponse {
  scan: ScanResult;
  fill: Record<string, FillOutcome>;
  mark: null;
  reveal: null;
  'ensure-rows': number;
}
export type Reply<T> = { ok: true; value: T } | { ok: false; error: string };

export type BackgroundEvent = { type: 'toolbar-clicked'; tabId: number };
