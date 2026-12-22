import type { ScanResult } from '../types';
import { GenericAdapter } from './generic';
import { GreenhouseAdapter } from './greenhouse';
import type { ATSAdapter, FieldHandle } from './types';
import { WorkdayAdapter } from './workday';

/** First match wins; the generic adapter matches everything and stays last. */
export const ADAPTERS: ATSAdapter[] = [new GreenhouseAdapter(), new WorkdayAdapter(), new GenericAdapter()];

export const pickAdapter = (doc: Document, url: URL): ATSAdapter => ADAPTERS.find((a) => a.matches(doc, url))!;

export async function scanPage(doc: Document, url: URL): Promise<{ adapter: ATSAdapter; handles: FieldHandle[]; result: ScanResult }> {
  const adapter = pickAdapter(doc, url);
  const job = await adapter.parseJob(doc, url);
  const handles = adapter.scan(doc);
  return {
    adapter, handles,
    result: { ats: adapter.id, job, fields: handles.map((h) => h.field), step: adapter.step?.(doc), sections: adapter.sections?.(doc) },
  };
}
export * from './types';
export { workdayApiUrl } from './workday';
