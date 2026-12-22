import { useState } from 'react';
import type { PanelState, Session } from './session';

export function JobCard({ session, state }: { session: Session; state: PanelState }) {
  const { job, application, vault } = state;
  const suggested = session.suggestedResume();
  const [resumeId, setResumeId] = useState<string | null>(null);
  const [logged, setLogged] = useState(false);
  const chosen = resumeId ?? (application?.resumeId || suggested?.id) ?? '';
  const resume = vault!.resumes.find((r) => r.id === chosen);

  return (
    <section className="job">
      <h1>{job.title || 'Untitled role'}</h1>
      <p>{job.company || 'Unknown company'}</p>
      <details>
        <summary>{job.description ? 'Job details' : 'No job description found. Paste it for better drafts'}</summary>
        <label>Role<input value={job.title} onChange={(e) => session.setJob({ title: e.target.value })} /></label>
        <label>Company<input value={job.company} onChange={(e) => session.setJob({ company: e.target.value })} /></label>
        <label>Job description<textarea rows={8} value={job.description} onChange={(e) => session.setJob({ description: e.target.value })} /></label>
      </details>
      {vault!.resumes.length > 0 && (
        <label>Resume to upload
          <select value={chosen} onChange={(e) => setResumeId(e.target.value)}>
            <option value="">Not chosen</option>
            {vault!.resumes.map((r) => <option key={r.id} value={r.id}>{r.name}{r.id === suggested?.id ? ' (suggested)' : ''}</option>)}
          </select>
          {resume?.notes && <small>{resume.notes}</small>}
        </label>
      )}
      <div className="row">
        <button className="primary" onClick={async () => { await session.log('Reviewed', chosen); setLogged(true); }}>Mark Ready &amp; Log to Tracker</button>
        {application && <span className="tracked" role="status">{logged ? 'Logged as ' : 'In tracker: '}{application.status}</span>}
      </div>
      <small>You submit the application yourself on the page.</small>
    </section>
  );
}
