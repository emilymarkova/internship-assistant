/** Core schemas shared by the dashboard and the extension. */

export type YesNo = 'yes' | 'no' | '';
export type ATSType = 'greenhouse' | 'workday' | 'generic';

export interface EducationItem {
  id: string;
  school: string;
  degree: string;
  fieldOfStudy: string;
  gpa: string;
  /** YYYY-MM */
  startDate: string;
  /** YYYY-MM. Expected graduation if still enrolled. */
  endDate: string;
}

export interface UserProfile {
  id: 'me';
  firstName: string;
  lastName: string;
  preferredName: string;
  email: string;
  phone: string;
  phoneType: string;
  address: { line1: string; city: string; state: string; postalCode: string; country: string };
  links: { linkedin: string; github: string; portfolio: string; other: string };
  education: EducationItem[];
  /** YYYY-MM. Falls back to the first education entry's end date when empty. */
  graduationDate: string;
  workAuthorization: {
    /** Countries you may work in today, e.g. ["United States"]. */
    authorizedCountries: string[];
    /** Do you need sponsorship, now or in the future, in those countries? */
    requiresSponsorship: YesNo;
    notes: string;
  };
  locationPreferences: string[];
  willingToRelocate: YesNo;
  skills: string[];
  /** Free-form guidance on how you write; passed to the drafting prompt. */
  writingStyle: string;
  updatedAt: string;
}

export type ExperienceKind = 'work' | 'project' | 'leadership' | 'research' | 'volunteer';

export interface ExperienceItem {
  id: string;
  kind: ExperienceKind;
  title: string;
  organization: string;
  location: string;
  /** YYYY-MM */
  startDate: string;
  /** YYYY-MM, empty while current */
  endDate: string;
  current: boolean;
  url: string;
  summary: string;
  bullets: string[];
  /** e.g. full-stack, backend, mobile, leadership */
  tags: string[];
  updatedAt: string;
}

/** Metadata only. The PDF itself stays in IndexedDB or Cloud Storage. */
export interface ResumeVersion {
  id: string;
  name: string;
  fileName: string;
  size: number;
  /** When to use this version. */
  notes: string;
  tags: string[];
  updatedAt: string;
}

export interface PastApplicationQA {
  id: string;
  question: string;
  /** The final, human-edited answer. */
  answer: string;
  company: string;
  role: string;
  jobDescription: string;
  jobUrl: string;
  ats: ATSType | '';
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export const APPLICATION_STATUSES = ['Prefilled', 'Reviewed', 'Submitted', 'Interview', 'Rejected'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface ContextRef {
  type: 'experience' | 'archive';
  id: string;
  label: string;
}

export interface ApplicationRecord {
  id: string;
  company: string;
  role: string;
  ats: ATSType;
  url: string;
  status: ApplicationStatus;
  /** YYYY-MM-DD */
  date: string;
  resumeId: string;
  contextUsed: ContextRef[];
  notes: string;
  updatedAt: string;
}

export interface VaultSnapshot {
  version: 1;
  profile: UserProfile;
  experiences: ExperienceItem[];
  resumes: ResumeVersion[];
  archive: PastApplicationQA[];
  applications: ApplicationRecord[];
}

/* ---------- Page scanning and prefilling ---------- */

export type ATSFieldKind =
  | 'text' | 'textarea' | 'email' | 'tel' | 'url' | 'number' | 'date'
  | 'select' | 'combobox' | 'multiselect' | 'radio' | 'checkbox' | 'checkbox-group' | 'file';

export type SectionKind = 'work' | 'education' | 'website';

export interface ATSField {
  /** Stable for the lifetime of the current step. */
  id: string;
  label: string;
  kind: ATSFieldKind;
  required: boolean;
  /** Known choices. Undefined for custom dropdowns that only render when opened. */
  options?: string[];
  currentValue: string;
  maxLength?: number;
  /** Repeating section this field lives in, e.g. the 2nd work experience. */
  section?: { kind: SectionKind; index: number };
  /** name / id / automation-id / autocomplete / placeholder, used by the matcher. */
  hints: string[];
}

export interface JobPosting {
  title: string;
  company: string;
  description: string;
  url: string;
}

export interface ScanResult {
  ats: ATSType;
  job: JobPosting;
  fields: ATSField[];
  /** Current step in a multi-step wizard. */
  step?: string;
  /** Rows currently on the page in repeating sections. */
  sections?: Partial<Record<SectionKind, number>>;
}

/** exact = green, ai-draft = amber, needs-input = red */
export type PrefillStatus = 'exact' | 'ai-draft' | 'needs-input';

export interface PrefillResult {
  fieldId: string;
  status: PrefillStatus;
  value: string;
  /** Equivalent spellings to try against dropdown options, best first. */
  alternates?: string[];
  /** Human-readable explanation shown under the field. */
  reason: string;
  contextUsed: ContextRef[];
  /** True for open-ended questions that can be drafted. */
  draftable: boolean;
  /** Written to the page and verified by reading it back. */
  applied: boolean;
  edited: boolean;
}

export interface FillOutcome {
  ok: boolean;
  /** What the control reads after filling. */
  value: string;
  reason?: string;
}

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

export function emptyProfile(): UserProfile {
  return {
    id: 'me', firstName: '', lastName: '', preferredName: '', email: '', phone: '', phoneType: 'Mobile',
    address: { line1: '', city: '', state: '', postalCode: '', country: '' },
    links: { linkedin: '', github: '', portfolio: '', other: '' },
    education: [], graduationDate: '',
    workAuthorization: { authorizedCountries: [], requiresSponsorship: '', notes: '' },
    locationPreferences: [], willingToRelocate: '', skills: [], writingStyle: '', updatedAt: '',
  };
}

export function emptyVault(): VaultSnapshot {
  return { version: 1, profile: emptyProfile(), experiences: [], resumes: [], archive: [], applications: [] };
}
