import type { ATSType, JobPosting } from '../types';
import { blockText, firstText } from '../dom/read';
import { collapse } from '../util/text';
import { GenericAdapter } from './generic';
import type { FieldHandle } from './types';

/**
 * Greenhouse ships two front ends:
 *  - classic (boards.greenhouse.io): #application_form with native selects
 *  - current (job-boards.greenhouse.io): React form with react-select comboboxes
 * Both also run inside an iframe (/embed/job_app) on company career pages; the extension
 * injects into every frame, so the adapter just runs in the frame that holds the form.
 */
export class GreenhouseAdapter extends GenericAdapter {
  override readonly id: ATSType = 'greenhouse';

  override matches(doc: Document, url: URL): boolean {
    return /(^|\.)greenhouse\.io$/.test(url.hostname)
      || !!doc.querySelector('form#application_form[action*="greenhouse"], form[action*="boards.greenhouse.io"], form[action*="boards-api.greenhouse.io"]');
  }

  override async parseJob(doc: Document, url: URL): Promise<JobPosting> {
    const base = await super.parseJob(doc, url);
    // "Job Application for Software Engineer Intern at Acme"
    const t = /^Job Application for (.+) at (.+)$/i.exec(collapse(doc.title));
    const slug = url.searchParams.get('for') ?? (/greenhouse\.io$/.test(url.hostname) ? url.pathname.split('/')[1] : '') ?? '';
    return {
      title: firstText(doc, '.app-title', '.job__title h1', '.job__title') || t?.[1] || base.title,
      company: firstText(doc, '.company-name').replace(/^at\s+/i, '') || t?.[2] || (slug === 'embed' ? '' : slug) || base.company,
      description: blockText(doc.querySelector('.job__description, #content')) || base.description,
      url: url.href,
    };
  }

  override scan(doc: Document): FieldHandle[] {
    const form = doc.querySelector('#application-form, #application_form, form[action*="greenhouse"], .application--form');
    const handles = this.collect(form ?? doc);
    for (const h of handles) {
      // The upload widgets label their hidden input "Attach"; the real name is on the group.
      if (h.field.kind === 'file') {
        const group = h.el.closest('[role="group"], .field, fieldset, .file-upload');
        const lab = firstText(group ?? doc.createElement('div'), '.upload-label', 'legend', '[id^="upload-label"]', 'label:not(.visually-hidden)');
        h.field.label = lab.replace(/\*/g, '').trim() || h.field.label;
        h.box = (group as HTMLElement) ?? h.box;
      }
      // Demographic blocks are optional EEO surveys. Tag them so the sensitive rule catches odd wordings.
      if (h.el.closest('#demographic_questions, .demographic_question, #eeoc_fields, [class*="eeoc" i], [class*="demographic" i], [id*="demographic" i]')) h.field.hints.push('demographic');
    }
    return this.finish(handles);
  }
}
