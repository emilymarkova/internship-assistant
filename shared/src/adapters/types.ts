import type { ATSField, ATSType, FillOutcome, JobPosting, ScanResult, SectionKind } from '../types';

/** A scanned field plus the live DOM needed to write to it. Never leaves the content script. */
export interface FieldHandle {
  field: ATSField;
  el: HTMLElement;
  /** Element to outline on the page. */
  box: HTMLElement;
  options?: { label: string; el: HTMLElement }[];
  /** Split date inputs (Workday). */
  parts?: { month?: HTMLInputElement; day?: HTMLInputElement; year?: HTMLInputElement };
}

export interface ATSAdapter {
  readonly id: ATSType;
  matches(doc: Document, url: URL): boolean;
  parseJob(doc: Document, url: URL): Promise<JobPosting>;
  scan(doc: Document): FieldHandle[];
  fill(h: FieldHandle, values: string[]): Promise<FillOutcome>;
  step?(doc: Document): string | undefined;
  sections?(doc: Document): ScanResult['sections'];
  /** Click the section's "Add" button until it holds `count` rows. Returns the final row count. */
  ensureRows?(doc: Document, kind: SectionKind, count: number): Promise<number>;
}
