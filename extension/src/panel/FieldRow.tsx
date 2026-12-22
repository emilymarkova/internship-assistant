import { useState } from 'react';
import { archiveRef, experienceRef, rankArchive, rankExperiences, sensitiveReason, type ATSField, type ContextRef, type PrefillResult } from '@ia/shared';
import { STATUS } from './App';
import type { PanelState, Session } from './session';

interface Props { field: ATSField; result: PrefillResult; session: Session; state: PanelState }

export function FieldRow({ field, result: r, session, state }: Props) {
  const [picking, setPicking] = useState(false);
  const [saved, setSaved] = useState(false);
  const drafting = state.drafting.has(field.id);
  // Files, multi-selects and sensitive questions are answered on the page, not here.
  const manual = field.kind === 'file' || field.kind === 'checkbox-group' || (field.kind === 'multiselect' && r.status === 'needs-input') || !!sensitiveReason(field);
  const label = field.label || 'Unlabeled field';
  const where = field.section ? { work: 'Work', education: 'Education', website: 'Website' }[field.section.kind] + ` ${field.section.index + 1}` : '';
  const change = (v: string) => { setSaved(false); session.edit(field.id, v); };

  return (
    <li data-s={r.status} data-field={label}>
      <div className="head">
        <button className="link label" title="Show on page" onClick={() => session.reveal(field.id)}>{where && <span className="where">{where}: </span>}{label}{field.required && <span aria-label="required"> *</span>}</button>
        <span className="badge">{STATUS[r.status]}</span>
      </div>

      {!manual && (field.options?.length ? (
        <select aria-label={label} value={field.options.includes(r.value) ? r.value : ''} onChange={(e) => change(e.target.value)}>
          <option value="">Choose…</option>
          {field.options.map((o, i) => <option key={i}>{o}</option>)}
        </select>
      ) : field.kind === 'textarea' || r.draftable ? (
        <textarea aria-label={label} rows={r.value ? 7 : 2} value={r.value} disabled={drafting} onChange={(e) => change(e.target.value)} />
      ) : (
        <input aria-label={label} value={r.value} onChange={(e) => change(e.target.value)} />
      ))}

      <p className="reason">
        {drafting ? 'Drafting…' : r.reason}
        {!drafting && r.value && !manual && (r.applied ? ' · On page' : ' · Not on page yet')}
        {field.maxLength && r.draftable && r.value && ` · ${r.value.length}/${field.maxLength}`}
      </p>
      {!r.applied && !!field.currentValue && !manual && <p className="reason">Page has: {field.currentValue.slice(0, 120)}</p>}
      {r.contextUsed.length > 0 && <p className="reason">Drew on {r.contextUsed.map((c) => c.label).join('; ')}</p>}

      <div className="row">
        {manual ? <button onClick={() => session.reveal(field.id)}>Show on page</button>
          : !r.applied && <button disabled={!r.value || drafting} onClick={() => session.apply(field.id)}>Apply to page</button>}
        {r.draftable && !manual && (
          <>
            <button disabled={drafting} aria-expanded={picking} onClick={() => setPicking(!picking)}>{r.value ? 'Regenerate with more context' : 'Draft with chosen context'}</button>
            <button disabled={!r.value.trim() || drafting || saved} onClick={async () => { await session.saveToArchive(field.id); setSaved(true); }}>{saved ? 'Saved to Archive' : 'Save this final answer to Archive'}</button>
          </>
        )}
      </div>
      {picking && <ContextPicker field={field} result={r} session={session} state={state} close={() => setPicking(false)} />}
    </li>
  );
}

function ContextPicker({ field, result, session, state, close }: Props & { close: () => void }) {
  const v = state.vault!;
  const exps = rankExperiences(field.label, state.job, v.experiences, 50).map((s) => experienceRef(s.item));
  const past = rankArchive(field.label, state.job, v.archive, 20).map((s) => archiveRef(s.item));
  const [picked, setPicked] = useState<ContextRef[]>(() => (result.contextUsed.length ? result.contextUsed : [...exps.slice(0, 2), ...past.slice(0, 1)]));
  const [instruction, setInstruction] = useState('');
  const isOn = (r: ContextRef) => picked.some((p) => p.id === r.id && p.type === r.type);
  const group = (title: string, refs: ContextRef[]) => refs.length > 0 && (
    <fieldset>
      <legend>{title}</legend>
      {refs.map((r) => (
        <label key={r.id} className="check">
          <input type="checkbox" checked={isOn(r)} onChange={() => setPicked(isOn(r) ? picked.filter((p) => p.id !== r.id) : [...picked, r])} /> {r.label}
        </label>
      ))}
    </fieldset>
  );
  return (
    <div className="picker">
      {group('Experiences and projects, best fit first', exps)}
      {group('Past answers', past)}
      <label>Anything to add or change?
        <textarea rows={2} value={instruction} placeholder="Lead with the outage story, keep it under 80 words" onChange={(e) => setInstruction(e.target.value)} />
      </label>
      <button className="primary" disabled={!picked.length} onClick={() => { close(); void session.draft(field.id, { pinned: picked, instruction, previousDraft: result.value }); }}>Write draft</button>
    </div>
  );
}
