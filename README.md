# Dossier: internship application assistant

Prefills internship applications from your own profile, drafts open-ended answers in your own voice, and highlights every field for review. **It never submits an application and never moves a form to the next step.** You do both.

| Folder | What it is |
| --- | --- |
| `dashboard/` | React + Tailwind site: profile, experience library, resumes, past answers, application tracker |
| `extension/` | Chrome extension (Manifest V3): side panel, on-page highlights |
| `shared/` | Types, ATS adapters, field matching, retrieval, LLM providers and prompt, sync protocol |
| `e2e/` | Runs the built extension in Chromium against Greenhouse, Workday and generic fixtures |

## Quick start (no accounts needed)

Needs Node 22+ and Chrome 120+.

```bash
npm install
```

```bash
npm run dev
```

Open the printed address and choose **Load sample data**, or start with Profile.

## Deploy the dashboard to GitHub Pages

> **Publishing is off by default.** The deploy workflow runs only when you start it from the Actions tab, so pushing never puts the site online. The steps below are for making it public.

1. Create an empty GitHub repository, for example `internship-assistant`. On GitHub Free, Pages needs a public repository. The site contains code only: your data stays in your browser or your Firebase project.
2. Push this folder to `main`:

   ```bash
   git init -b main && git add . && git commit -m "Initial commit"
   ```

   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/internship-assistant.git
   ```

   ```bash
   git push -u origin main
   ```

3. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Open **Actions**, choose **Deploy dashboard to GitHub Pages**, then **Run workflow**. 
5. Your site is at `https://YOUR_USERNAME.github.io/internship-assistant/`. Run the workflow again to update it, or add a `push` trigger in `.github/workflows/deploy.yml` to redeploy on every push.

The workflow reads the base path from your Pages settings, so renaming the repository or using a custom domain needs no code change. To build by hand:

```bash
VITE_BASE_PATH=/internship-assistant/ npm run build:dashboard
```

Routes use `HashRouter` (`/#/archive`), so refreshing never gives a 404.

## Load the extension

```bash
npm run build:extension
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select `extension/dist`.
3. Pin Dossier, then click its icon to open the side panel.
4. In the panel's **Settings**, paste your dashboard address (the dashboard's own Settings page shows it) and choose **Connect dashboard**. Allow the access Chrome asks about.
5. Optional: add a Claude or OpenAI API key there. Without one, Dossier fills exact matches and reuses close past answers.

After changing code, rebuild and press the reload icon on `chrome://extensions`.

## Using it

1. Open an application and click the Dossier icon. The panel lists every field and what it plans to enter.
2. **Prefill this step** fills the page. Existing values are kept unless you tick *Replace values already on the page*.
3. Review. Each field has the same color in the panel and on the page:
   - **Green, exact match:** from your profile, or already answered by you.
   - **Amber, AI draft:** read it, edit it, *Regenerate with more context*, or *Save this final answer to Archive*.
   - **Red, needs input:** yours to answer.
4. On Workday, press **Save and Continue** yourself, then **Re-scan Current Step** in the panel. On *My Experience*, the panel offers to add the missing rows first.
5. **Mark Ready & Log to Tracker**, then submit on the page yourself.

Always left to you: file uploads, multi-selects, EEO and demographic questions, salary, legal history, identity numbers, signatures and consent. These are never sent to an AI provider. A dropdown with no single clear match is left red rather than guessed.

On sites other than Greenhouse and Workday, Dossier can read a tab only after you click its icon there.

## The no-submit rule

- `shared/src/dom/safe-click.ts` is the only code that can click. It allows four things (open a dropdown, choose an option, toggle a checkbox or radio, press a section's *Add*) and refuses submit, next and save controls and links.
- While Dossier writes to a page, any submit event the page fires is cancelled.
- `shared/test/safety.test.ts` fails if any other page-facing file clicks, submits, or builds mouse events. The deploy workflow runs it.

## Storage

**This browser (default).** IndexedDB, including PDFs. Clearing site data deletes it, so use **Settings > Export vault** for backups. PDFs are not in the export.

**Firebase (optional, syncs across devices).**

1. In the [Firebase console](https://console.firebase.google.com), create a project and add a **Web app**.
2. **Authentication:** enable Google and/or Email/Password. Under *Settings > Authorized domains*, add `YOUR_USERNAME.github.io`.
3. Create a **Firestore** database and a **Cloud Storage** bucket. New Storage buckets require the pay-as-you-go plan.
4. Paste `firestore.rules` and `storage.rules` from this repository into each product's **Rules** tab and publish. Without them your data is either blocked or exposed.
5. In the dashboard, open **Settings > Storage** and paste the config snippet. *Copy this browser's data to Firebase* moves existing data over.

To build the config in instead, copy `dashboard/.env.example` to `dashboard/.env.local`, or set the same names as repository **Variables** for the workflow.

## Keys and privacy

- Firebase web config is public by design; the rules protect the data. LLM keys are not public, so there is no environment variable for them. Enter them in Settings, once in the dashboard and once in the extension. They are kept unencrypted on that device and are never synced or exported. Use a key with a low spending limit.
- Drafting sends the question, job description, education, skills, location preferences, writing notes, and the selected experiences and past answers. It does not send your name, contact details, address or work authorization, unless you wrote them into those texts.
- The extension accepts sync messages only from the exact dashboard address you connected.
- The default Claude model, `claude-opus-5-6`, requires 30-day data retention. Any other model id can be entered in Settings.

## How drafting works

`shared/src/context/retrieval.ts` ranks experiences by the question, the job description and your tags, and ranks past answers mainly by question similarity. `shared/src/llm/prompt.ts` holds the prompt. The model must use only supplied facts, match your past writing, avoid stock phrases, and name anything missing. It returns JSON with the answer and the entries it used, which the tracker records. Page text is escaped and treated as data, so a job posting cannot give the model instructions.

## Extending

- **New ATS:** extend `GenericAdapter` in `shared/src/adapters/`, override `matches` and whatever differs, and add it before the generic adapter in `adapters/index.ts`. Add its host to `extension/public/manifest.json`.
- **New LLM provider:** implement `LLMProvider` and add a case in `shared/src/llm/index.ts`.
- **Field not recognized:** add a rule in `shared/src/matching/rules.ts` and a case in `shared/test/matching.test.ts`.

```bash
npm run typecheck && npm test
```

```bash
npm run test:e2e
```

The e2e run needs Playwright: `npm i --no-save playwright && npx playwright install chromium`.

## Known limits

- Greenhouse and Workday change their markup, and Workday varies by employer. The adapters are tested against fixtures modeled on that markup, not live sites. Fields that can't be filled turn red instead of failing silently.
- The extension syncs only while the dashboard is open in the same Chrome profile. Until then, new records wait in the extension.
