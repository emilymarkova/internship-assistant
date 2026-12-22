// Mirrors Workday's apply flow markup: formField wrappers, listbox buttons, Enter-to-search prompts,
// split dates, "Add" sections, and a next button that must never be pressed by the extension.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

window.nexts = 0; window.values = {};
const F = ({ id, label, required, children }) => <div data-automation-id={`formField-${id}`}><label htmlFor={id}>{label}{required && <abbr>*</abbr>}</label>{children}</div>;
const use = (id, init) => { const [v, set] = useState(init); window.values[id] = v; return [v, set]; };
const T = ({ id, k = id, area, ...p }) => { const [v, set] = use(k, ''); const C = area ? 'textarea' : 'input'; return <F id={id} {...p}><C id={k} value={v} onChange={(e) => set(e.target.value)} /></F>; };
const Listbox = ({ id, k = id, label, options, required }) => {
  const [v, set] = use(k, ''); const [open, setOpen] = useState(false);
  return <F id={id} label={label} required={required}><button type="button" id={k} aria-haspopup="listbox" aria-expanded={open} aria-label={`${label} ${v || 'Select One'} Required`} onClick={() => setTimeout(() => setOpen(true), 120)}>{v || 'Select One'}</button>
    {open && <div className="popup"><ul role="listbox">{['Select One', ...options].map((o) => <li key={o} role="option" aria-selected={o === v} onClick={() => { set(o); setOpen(false); }}>{o}</li>)}</ul></div>}</F>;
};
const Prompt = ({ id, k = id, label, options }) => {
  const [sel, set] = use(k, ''); const [q, setQ] = useState(''); const [hits, setHits] = useState([]);
  return <F id={id} label={label}><div data-automation-id="multiSelectContainer"><ul>{sel && <li data-automation-id="selectedItem">{sel}</li>}</ul>
    <div data-automation-id="multiselectInputContainer"><input id={k} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') setTimeout(() => setHits(options.filter((o) => q && o.toLowerCase().includes(q.toLowerCase()))), 200); if (e.key === 'Escape') setHits([]); }} /></div></div>
    {hits.length > 0 && <div className="popup" data-automation-id="activeListContainer">{hits.map((h) => <div key={h} data-automation-id="promptOption" data-automation-label={h} onClick={() => { set(h); setHits([]); setQ(''); }}>{h}</div>)}</div>}</F>;
};
const DateF = ({ id, k, label }) => { const [m, sm] = use(`${k}.m`, ''); const [y, sy] = use(`${k}.y`, ''); return <F id={id} label={label}><div data-automation-id="dateInputWrapper"><input aria-label="Month" role="spinbutton" data-automation-id="dateSectionMonth-input" value={m} onChange={(e) => sm(e.target.value)} />/<input aria-label="Year" role="spinbutton" data-automation-id="dateSectionYear-input" value={y} onChange={(e) => sy(e.target.value)} /></div></F>; };
const Check = ({ id, k, label }) => { const [v, set] = use(k, false); return <F id={id} label={label}><input type="checkbox" id={k} checked={v} onChange={(e) => set(e.target.checked)} /></F>; };
const Section = ({ name, id, row }) => { const [n, set] = useState(0); return (
  <div role="group" aria-labelledby={`${id}-section`}><h3 id={`${id}-section`}>{name}</h3>
    {Array.from({ length: n }, (_, i) => <div key={i} role="group" aria-labelledby={`${id}-${i + 1}-panel`}><h4 id={`${id}-${i + 1}-panel`}>{name} {i + 1}</h4>{row(i)}</div>)}
    <button type="button" data-automation-id="add-button" onClick={() => setTimeout(() => set(n + 1), 80)}>{n ? 'Add Another' : 'Add'}</button></div>); };

const STEPS = ['My Information', 'My Experience', 'Review'];
function App() {
  const [step, setStep] = useState(0);
  return <div data-automation-id="applyFlowPage"><h3>Software Engineer Intern</h3>
    <ol data-automation-id="progressBar">{STEPS.map((s, i) => <li key={s} data-automation-id={i === step ? 'progressBarActiveStep' : 'progressBarInactiveStep'}><label>{i === step ? `current step ${i + 1} of 3` : `step ${i + 1} of 3`}</label><label>{s}</label></li>)}</ol>
    {step === 0 && <div>
      <fieldset data-automation-id="formField-candidateIsPreviousWorker"><legend>Have you previously worked for Globex?<abbr>*</abbr></legend>{['Yes', 'No'].map((o) => <span key={o}><input type="radio" id={`pw-${o}`} name="candidateIsPreviousWorker" value={o} /><label htmlFor={`pw-${o}`}>{o}</label></span>)}</fieldset>
      <Listbox id="country" label="Country" required options={['Canada', 'United States of America', 'United Kingdom']} />
      <T id="legalName--firstName" label="First Name" required /><T id="legalName--lastName" label="Last Name" required />
      <T id="addressLine1" label="Address Line 1" /><T id="city" label="City" /><Listbox id="countryRegion" label="State" options={['Michigan', 'Minnesota']} /><T id="postalCode" label="Postal Code" />
      <Listbox id="phoneType" label="Phone Device Type" required options={['Home', 'Mobile', 'Work Mobile']} /><Prompt id="countryPhoneCode" label="Country Phone Code" options={['United States of America (+1)', 'Canada (+1)']} /><T id="phoneNumber" label="Phone Number" required /></div>}
    {step === 1 && <div>
      <Section name="Work Experience" id="Work-Experience" row={(i) => <><T id="jobTitle" k={`w${i}.title`} label="Job Title" required /><T id="companyName" k={`w${i}.co`} label="Company" required /><T id="location" k={`w${i}.loc`} label="Location" /><Check id="currentlyWorkHere" k={`w${i}.cur`} label="I currently work here" /><DateF id="startDate" k={`w${i}.from`} label="From" /><T id="roleDescription" k={`w${i}.desc`} label="Role Description" area /></>} />
      <Section name="Education" id="Education" row={(i) => <><Prompt id="school" k={`e${i}.school`} label="School or University" options={['Michigan State University', 'University of Michigan', 'University of Michigan - Flint']} /><Listbox id="degree" k={`e${i}.degree`} label="Degree" required options={['Associates', 'Bachelors', 'Masters']} /><Prompt id="fieldOfStudy" k={`e${i}.field`} label="Field of Study" options={['Computer Science', 'Computer Engineering']} /></>} />
      <Prompt id="skills" label="Type to Add Skills" options={['Go']} />
      <div role="group"><h3>Resume/CV</h3><div data-automation-id="file-upload-drop-zone">Drop files here<input type="file" data-automation-id="file-upload-input-ref" hidden /></div></div>
      <Section name="Websites" id="Websites" row={(i) => <T id="url" k={`s${i}`} label="URL" required />} /></div>}
    <div data-automation-id="pageFooter"><button type="button" data-automation-id="pageFooterNextButton" onClick={() => { window.nexts++; setStep(step + 1); }}>{step === 2 ? 'Submit' : 'Save and Continue'}</button></div></div>;
}
createRoot(document.getElementById('app')).render(<App />);
