// Mirrors the current job-boards.greenhouse.io form: controlled React inputs + the real react-select.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Select from 'react-select';

window.submits = 0;
const S = ({ id, label, options, required, multi }) => {
  const [v, setV] = useState(multi ? [] : null);
  window.values[id] = v;
  return (
    <div className="select"><div className="select__container">
      <label id={`${id}-label`} htmlFor={id} className="select__label">{label}{required && '*'}</label>
      <Select inputId={id} aria-labelledby={`${id}-label`} classNamePrefix="select" isMulti={multi} options={options.map((o) => ({ value: o, label: o }))} value={v} onChange={setV} />
    </div></div>
  );
};
const T = ({ id, label, area, required, ...p }) => {
  const [v, setV] = useState('');
  window.values[id] = v;
  const C = area ? 'textarea' : 'input';
  return <div className="input-wrapper"><label htmlFor={id}>{label}{required && <span aria-hidden="true">*</span>}</label><C id={id} aria-required={required} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { window.blurs[id] = true; }} {...p} /></div>;
};
window.values = {}; window.blurs = {};
function App() {
  const [auth, setAuth] = useState(null);
  return (
    <form id="application-form" className="application--form" onSubmit={(e) => { e.preventDefault(); window.submits++; }}>
      <T id="first_name" label="First Name" required autoComplete="given-name" /><T id="last_name" label="Last Name" required />
      <T id="email" label="Email" required /><S id="country" label="Country" options={['Canada +1', 'United States +1', 'United Kingdom +44']} />
      <T id="phone" label="Phone" type="tel" />
      <div role="group" className="file-upload" aria-labelledby="upload-label-resume"><div id="upload-label-resume" className="upload-label">Resume/CV*</div>
        <button type="button">Attach</button><label className="visually-hidden" htmlFor="resume">Attach</label><input id="resume" type="file" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} /></div>
      <S id="school--0" label="School" options={['Michigan State University', 'University of Michigan', 'University of Minnesota']} />
      <S id="degree--0" label="Degree" options={["Associate's Degree", "Bachelor's Degree", "Master's Degree"]} />
      <T id="question_1" label="LinkedIn Profile" />
      <div className="select__container"><label id="q2-label" htmlFor="question_2">Are you legally authorized to work in the United States?*</label>
        <Select inputId="question_2" aria-labelledby="q2-label" classNamePrefix="select" options={['Yes', 'No'].map((x) => ({ value: x, label: x }))} value={auth} onChange={(v) => { setAuth(v); window.values.question_2 = v; }} /></div>
      {auth && <T id="question_3" label="GitHub" />}
      <T id="question_4" label="Why are you interested in this role?" area required maxLength={600} />
      <T id="question_5" label="Describe a technical project you built." area />
      <S id="question_6" label="Which offices could you work from?" multi options={['Chicago', 'New York']} />
      <div id="demographic-section" className="demographic"><S id="gender" label="Gender" options={['Woman', 'Man', 'Decline to answer']} /></div>
      <button type="submit" className="btn">Submit application</button>
    </form>
  );
}
createRoot(document.getElementById('app')).render(<App />);
