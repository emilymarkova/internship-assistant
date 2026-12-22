import { emptyProfile, type VaultSnapshot } from './types';

/** Fictional data for trying the app and for tests. */
export function sampleVault(): VaultSnapshot {
  const updatedAt = '2026-11-01T12:00:00.000Z';
  const jd = 'Backend internship on the payments platform. You will build Go services, design PostgreSQL schemas and improve reliability.';
  return {
    version: 1,
    profile: {
      ...emptyProfile(), firstName: 'Maya', lastName: 'Okafor', email: 'maya.okafor@example.edu', phone: '555-010-0199',
      address: { line1: '12 Elm Street', city: 'Ann Arbor', state: 'MI', postalCode: '48104', country: 'United States' },
      links: { linkedin: 'https://www.linkedin.com/in/maya-example', github: 'https://github.com/maya-example', portfolio: 'https://maya.example.dev', other: '' },
      education: [{ id: 'edu1', school: 'University of Michigan', degree: 'Bachelor of Science', fieldOfStudy: 'Computer Science', gpa: '3.7', startDate: '2024-09', endDate: '2028-05' }],
      graduationDate: '2028-05',
      workAuthorization: { authorizedCountries: ['United States'], requiresSponsorship: 'no', notes: '' },
      locationPreferences: ['Chicago', 'New York', 'Remote'], willingToRelocate: 'yes',
      skills: ['TypeScript', 'Go', 'React', 'PostgreSQL', 'Kotlin'], writingStyle: 'Short, direct sentences. Contractions are fine.', updatedAt,
    },
    experiences: [
      {
        id: 'exp-transit', kind: 'project', title: 'BusBuddy', organization: '', location: '', startDate: '2025-09', endDate: '2025-12', current: false, url: 'https://github.com/maya-example/busbuddy',
        summary: 'Full-stack campus bus tracker used by classmates.',
        bullets: ['Built a React and Go app that shows live bus positions from the campus transit feed', 'Replaced per-request polling with one shared poller and server-sent events after the feed rate-limited us'],
        tags: ['full-stack', 'backend', 'React', 'Go'], updatedAt,
      },
      {
        id: 'exp-lab', kind: 'work', title: 'Software Assistant', organization: 'Library IT Services', location: 'Ann Arbor, MI', startDate: '2025-05', endDate: '', current: true, url: '',
        summary: 'Part-time developer on the room booking system.',
        bullets: ['Moved the booking database to PostgreSQL with a constraint that makes double bookings impossible', 'Wrote the first integration tests for the project'],
        tags: ['backend', 'PostgreSQL', 'databases'], updatedAt,
      },
      {
        id: 'exp-club', kind: 'leadership', title: 'Workshop Lead', organization: 'Mobile Dev Club', location: '', startDate: '2025-01', endDate: '', current: true, url: '',
        summary: 'Runs weekly Android workshops for beginners.', bullets: ['Rewrote the Kotlin curriculum around one app that grows each week'],
        tags: ['leadership', 'mobile', 'teaching'], updatedAt,
      },
    ],
    resumes: [],
    archive: [
      {
        id: 'qa-project', question: 'Describe a technical project you are proud of.', company: 'Northwind', role: 'Backend Intern', jobDescription: jd, jobUrl: '', ats: 'greenhouse', tags: ['project'],
        answer: "I built BusBuddy, a live bus tracker for campus. The first version polled the transit feed on every page load, and it got rate-limited within a day. I moved to one shared poller that pushes updates over server-sent events. It's a small system, but it taught me to ask who else is using a resource before I use it.",
        createdAt: updatedAt, updatedAt,
      },
      {
        id: 'qa-why', question: 'Why are you interested in this role?', company: 'Northwind', role: 'Backend Intern', jobDescription: jd, jobUrl: '', ats: 'greenhouse', tags: ['motivation'],
        answer: "Northwind's payments team works on the kind of problem I liked most at my library job: making a bad state impossible instead of cleaning it up later. I added a database constraint there that ended double bookings. I'd like to learn how that thinking works when the rows are money.",
        createdAt: updatedAt, updatedAt,
      },
    ],
    applications: [
      { id: 'app-northwind', company: 'Northwind', role: 'Backend Intern', ats: 'greenhouse', url: '', status: 'Submitted', date: '2026-10-28', resumeId: '', contextUsed: [{ type: 'experience', id: 'exp-lab', label: 'Software Assistant, Library IT Services' }], notes: '', updatedAt },
    ],
  };
}
