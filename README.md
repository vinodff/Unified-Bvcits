# CampusBridge — Agentic AI Workflows for Campus

**Team Tech Pros · HWA26-EYXD · HackWithAditya 2026** (National Level 48-Hour Hackathon, 18–20 Dec 2026 · Team No. 67 · Hall 2.2 · 5 members)

CampusBridge runs real campus workflows on top of BVCITS 2.0, the college portal we rebuilt in Phase 1:

- **R1** Staff request a circular, AI drafts it in the college format, and the HOD approves it. It then publishes to the portal, Telegram and email at a scheduled time, with a full history.
- **R2** Opportunities come from public feeds and are ranked for each student. Students get reminders 3 days before deadlines and a résumé score with three fixes.
- **R3** A Telugu–English (and Hindi) campus assistant answers from campus documents with citations. When it is unsure, it hands over to the right office. It works on the web and on Telegram.
- **R4** Four roles, 403 for the wrong role, validation, 429 rate limits, protected data and an admin audit log.
- **R5** Every main screen works in English, Telugu and Hindi, with read-aloud, a 360 px phone layout and a replayable tour.
- **Beyond Phase 2** An Opportunities Agent, a Marketing Studio with a Blog Agent, a Placement Cell Agent that turns a company name into a practice exam and mock interview, and our own AI mock interview app, Rehearse ([details](#beyond-phase-2--more-value-for-the-college)).

**Submission files:** [EVIDENCE.md](EVIDENCE.md) (test results and logs) · [project documentation](docs/campusbridge/documentation.html) (uploaded as `HWA26-EYXD_docs.pdf`) · [screenshots/](screenshots/) · demo video `HWA26-EYXD_demo.mp4` ([script](docs/campusbridge/DEMO-VIDEO-SCRIPT.md)) · git tag `phase2-final`

## Problem

College notices move through paper, WhatsApp forwards and notice boards. Nobody can tell who approved what, or when. Students miss internship deadlines because listings are scattered and unranked. Answers to simple questions (fees, HODs, timings) need a visit to the office, and many students and parents prefer Telugu or Hindi on a small phone.

## What we built

| | |
|---|---|
| **Users** | Student, Staff, HOD, Admin (demo sign-in buttons, synthetic data only) |
| **Web app** | Next.js 16 + TypeScript dashboard at `/dashboard`, English / తెలుగు / हिन्दी |
| **Data** | Supabase (PostgreSQL, Auth, Row Level Security) running locally in Docker, plus a `node:sqlite` store for circulars, audit and outboxes |
| **Background worker** | `scripts/bridge-worker.ts`: scheduled publishing, Telegram bot, Resend email, deadline reminders, opportunity discovery |
| **AI** | Gemini free tier (failover chain) or local Ollama for circular drafts, with an offline template fallback. The assistant uses grounded retrieval over campus records, not free generation |
| **Cost** | Free and open-source tools, free tiers and sandbox modes only. No real money, no real personal data |

## Architecture (one page)

![CampusBridge architecture](docs/campusbridge/architecture-dashboard.png)

Source: [`docs/campusbridge/architecture-dashboard.svg`](docs/campusbridge/architecture-dashboard.svg). The portable edition (see [Run it](#run-it--one-command)) has its own diagram in [`docs/campusbridge/architecture.png`](docs/campusbridge/architecture.png).

## Requirements → code → proof

Every "Done when" check from the Phase-2 requirements document, where it is implemented and how to verify it. Screenshots are in [`screenshots/`](screenshots/). Test and measurement output is in [`EVIDENCE.md`](EVIDENCE.md).

### R1 · Approval-driven communication workflow

| # | Done when | Implementation | Proof |
|---|---|---|---|
| R1.1 | Staff request a circular; AI drafts it in the college format within 30 s | [`circulars-draft.ts`](src/backend/bridge/circulars-draft.ts): local Ollama → Gemini failover chain → deterministic template, with a 25 s budget. Any draft that changes a number is rejected. The college letterhead and signatory are added in code | [Request form](screenshots/R1-1-staff-request-circular-form.png) · audit row "gemini draft in 8.7s" ([audit](screenshots/R4-4-admin-audit-log.png)) · test *drafts with Gemini only when chosen, fails over between models and keeps every number* ([`circulars.test.ts`](src/backend/bridge/circulars.test.ts)) |
| R1.2 | HOD approves, edits or rejects; nothing is published without approval | [`circulars/workflow.ts`](src/shared/bridge/circulars/workflow.ts), [`circulars.ts`](src/backend/bridge/circulars.ts), [`api/bridge/circulars`](src/app/api/bridge/circulars/route.ts). Only the department's HOD can approve, never the author. Staff, other departments and self-approval get 403 | [HOD review](screenshots/R1-2-hod-review-approve-edit-reject.png) · test *enforces authorship, department, role and independent approval* |
| R1.3 | Approved circulars publish to the portal and Telegram at a scheduled time | Admin chooses **Publish now** or an IST time. The worker's `runQueue()` ([`jobs.ts`](src/backend/bridge/jobs.ts)) publishes once at that time to the portal, the department Telegram channel ([`telegram.ts`](src/backend/bridge/telegram.ts)) and student email ([`email.ts`](src/backend/bridge/email.ts)) | [Published](screenshots/R1-3-published-circulars-portal.png) · [Telegram, email & scheduler](screenshots/R1-3-telegram-email-scheduler.png) · `npm run bridge:flow` |
| R1.4 | Every edit and approval is recorded with user and time | Append-only revisions (each decision stores its exact copy) and the `bridge_audit` table ([`db.ts`](src/backend/bridge/db.ts)) | [Record history: #1 draft (staff) → #2 approved (HOD) → #3–4 scheduled → #5 published (admin)](screenshots/R1-4-circular-record-who-and-when.png) |

### R2 · Opportunity discovery and matching

| # | Done when | Implementation | Proof |
|---|---|---|---|
| R2.1 | Opportunities from at least 3 feeds | [`public-boards.ts`](src/backend/opportunities/public-boards.ts): Greenhouse, Lever and Ashby public job-board APIs. [`public-events.ts`](src/backend/opportunities/public-events.ts): Unstop and CodeChef public APIs. [`discover.ts`](src/backend/opportunities/discover.ts): allow-listed search (Internshala, Devpost, …). Trust, seniority and region gates in [`verify.ts`](src/backend/opportunities/verify.ts) and [`region.ts`](src/backend/opportunities/region.ts) | "Opportunity feeds" job on the [scheduler screen](screenshots/R1-3-telegram-email-scheduler.png) · `npm run opportunities:daily` |
| R2.2 | Each student gets a ranked list; precision@5 ≥ 0.6 on 20 test profiles | [`matches.ts`](src/backend/bridge/matches.ts) with [`fit.ts`](src/backend/opportunities/fit.ts): fit score with reasons (matching skills, department topics, preferences, missing skills) | **P@5 = 0.89** on 20 hand-labelled profiles and 37 listings ([`matches.benchmark.test.ts`](src/backend/bridge/matches.benchmark.test.ts)) · [student 1](screenshots/R2-2-matches-student-1.png) vs [student 2](screenshots/R2-2-matches-student-2-different-list.png) |
| R2.3 | Deadline reminders go out 3 days before | `syncReminders()` in [`jobs.ts`](src/backend/bridge/jobs.ts) (IST dates, deduplicated). [`notify.ts`](src/backend/bridge/notify.ts) emails 3-day and 1-day reminders | [Deadline alerts](screenshots/R2-3-deadline-alerts-3-days.png) · tests in [`jobs.test.ts`](src/backend/bridge/jobs.test.ts), [`email.test.ts`](src/backend/bridge/email.test.ts) |
| R2.4 | Résumé feedback: score out of 100 with 3 specific improvements | `resumeFeedback()` in [`matches-feedback.ts`](src/backend/bridge/matches-feedback.ts). Weighted checklist (structure 70 %, action verbs and measurable results 30 %), with read-aloud | [82/100 + three improvements](screenshots/R2-4-resume-score-and-3-improvements.png) |

### R3 · Bilingual campus assistant

| # | Done when | Implementation | Proof |
|---|---|---|---|
| R3.1 | Answers come from campus documents with citations | [`ask.ts`](src/shared/bridge/ask.ts), [`directory-answer.ts`](src/shared/bridge/directory-answer.ts), [`public-sources.ts`](src/shared/bridge/public-sources.ts): English/Telugu/Hindi search over the campus records. Every answer links its source (`/campus-records`, official college pages) | [English](screenshots/R3-1-assistant-english-with-citation.png) · [Telugu](screenshots/R3-1-assistant-telugu-with-citation.png) |
| R3.2 | ≥ 85 % correct on 30 test questions | [`ask.benchmark.test.ts`](src/shared/bridge/ask.benchmark.test.ts): 30 English, Telugu and Hindi questions. Each must match the answer text, the language, the cited source and the office | **30/30 (100 %)**, p95 14 ms in process · the web chat path also scores 30/30 |
| R3.3 | When unsure, hands over to the right office with contact details | Office routing with phone and email when the records do not answer | [Hand-off](screenshots/R3-3-assistant-handoff-to-office.png) |
| R3.4 | Works on the web and as a Telegram bot | The same answer function serves the web chat, the `/api/bridge/telegram` webhook and the worker's long-polling bot ([`telegram.ts`](src/backend/bridge/telegram.ts)) | "Test the Telegram bot here" on the [scheduler screen](screenshots/R1-3-telegram-email-scheduler.png) |

### R4 · Role-based access and protection of student and staff data

| # | Done when | Implementation | Proof |
|---|---|---|---|
| R4.1 | Login with student, staff, HOD and admin; each API/action checks the role and returns 403 | Supabase Auth sign-in. [`permissions.ts`](src/backend/bridge/permissions.ts) maps accounts to the four roles. `bridgeApi()` and `requireBridgePage()` in [`server.ts`](src/backend/bridge/server.ts) check the role before any handler runs | [Student calling an admin API → 403](screenshots/R4-1-student-calling-admin-api-gets-403.png) · `access.denied` row in the [audit log](screenshots/R4-4-admin-audit-log.png) · `npm run bridge:e2e` checks every role's screens |
| R4.2 | All inputs validated, main endpoints rate-limited (429), errors never crash the app | `readJson()` size limit → 413, per-route validation → 400, `withinLimit()` 20 requests a minute → 429, and every error returned as JSON with a status | `npm run bridge:perf` returns **429 on request 21** ([EVIDENCE.md](EVIDENCE.md)) |
| R4.3 | Passwords hashed, secrets only in .env, sensitive fields not exposed | Supabase Auth stores hashed passwords. Row Level Security is in [`supabase/migrations`](supabase/migrations). Secrets live only in git-ignored `.env.local` and `.data/local-supabase/app.env` ([`.env.example`](.env.example) has placeholders). Email addresses are masked in logs and the audit (`maskEmail()` in [`email.ts`](src/backend/bridge/email.ts)) | `git ls-files` contains no `.env` file except `.env.example` |
| R4.4 | Critical actions in an audit log with user, time and action, viewable by admin | `bridge_audit` ([`db.ts`](src/backend/bridge/db.ts)) records requests, approvals, schedules, publications, denials and rate limits. Admin page `/dashboard/audit` | [Audit log](screenshots/R4-4-admin-audit-log.png) |

### R5 · Telugu and Hindi support and accessible web app

| # | Done when | Implementation | Proof |
|---|---|---|---|
| R5.1 | All screens in English, Telugu and Hindi with a language switch | Globe switch in the header ([`lang-context.tsx`](src/frontend/components/i18n/lang-context.tsx), [`i18n/page.ts`](src/backend/i18n/page.ts)) | [Telugu](screenshots/R5-1-telugu-dashboard-360px.png) · [Hindi](screenshots/R5-1-hindi-dashboard-360px.png) · `npm run bridge:screens` checks every main screen's heading is in the selected script |
| R5.2 | Key result read aloud in the selected language | **Listen** on circulars, matches, alerts, résumé score and assistant answers. Device voice te-IN / hi-IN, with a server speech fallback | Listen buttons in the [résumé](screenshots/R2-4-resume-score-and-3-improvements.png) and [alerts](screenshots/R2-3-deadline-alerts-3-days.png) screenshots |
| R5.3 | Works at 360 px without horizontal scrolling; Lighthouse/scanner ≥ 90 or no critical issues | Phone-first layout. `npm run bridge:screens` checks every role's main screens at 360 px in Telugu and Hindi for sideways scroll and runs axe | **74/74 checks pass, 0 issues** (37 main screens across four roles, each in Telugu and Hindi) · [Telugu 360 px](screenshots/R5-3-telugu-opportunities-360px.png) · [Hindi 360 px](screenshots/R5-3-hindi-opportunities-360px.png) |
| R5.4 | First-run onboarding ≤ 5 steps, replayable | 3-step tour ([`PortalTour.tsx`](src/frontend/components/dashboard/PortalTour.tsx)) with **Replay tour** in the profile menu | [Tour](screenshots/R5-4-onboarding-tour-step1.png) · [Telugu tour](screenshots/R5-4-onboarding-telugu-360px.png) |

### NFR · Performance, automated tests and one-command setup

| # | Done when | Implementation | Proof |
|---|---|---|---|
| NFR.1 | Assistant answer under 5 s | Grounded retrieval in milliseconds. Optional model phrasing has a time budget | **p50 130 ms · p95 606 ms · max 606 ms** over HTTP for 15 English, Telugu and Hindi questions (`npm run bridge:perf`) |
| NFR.2 | Tests cover the Phase-2 code (≥ 60 %) and run with one command | `npm run bridge:check` runs the CampusBridge suite with a coverage report. `npm test` runs everything | **92.1 % lines · 89.0 % statements · 84.5 % branches · 94 % functions** on `src/backend/bridge` + `src/shared/bridge` (137 tests in 15 files) · **1,067 tests in 80 files pass** |
| NFR.3 | At least one end-to-end or integration test walks the main flow | `npm run bridge:e2e` (Playwright through all four roles) · `npm run bridge:flow` (staff → HOD → admin → scheduled publication → student) · *circular workflow with a real in-memory database* in [`circulars.test.ts`](src/backend/bridge/circulars.test.ts) | **25/25 role screens opened at 360 px, 0 failures** (`npm run bridge:e2e`) |
| NFR.4 | One-command setup and a README with run steps, env vars and test commands | `npm run bridge:local` or double-click `start-campusbridge.cmd`. The portable edition runs with `docker compose up` | This README · [Run it](#run-it--one-command) |

## Beyond Phase 2 — more value for the college

R1–R5 are complete above. The same platform also runs four agents that save the college and its students real time and money. They use the same sign-in, roles and audit rules. Each one works without paid APIs: the opportunity feeds are public, placement research falls back to Gemini's free tier when no OpenAI key is set, and marketing graphics default to the no-AI **Brand template**.

| Agent | What it does for the college | Measured in this repo | Code | Screenshot |
|---|---|---|---|---|
| **Opportunities Agent** | Every morning at 8:30 IST it checks public employer job boards (Greenhouse, Lever, Ashby) and student event sites (Unstop, CodeChef). It rejects scams and listings a student cannot apply to, and re-checks old links so closed ones disappear. Then it ranks what is left against each student's profile and résumé. Students stop searching dozens of sites by hand. | Today's run checked **63 pages from 5 sources in 17 s**: 48 verified, 5 rejected, 18 old links re-checked. **66 live, verified opportunities** on the feed | [`src/backend/opportunities`](src/backend/opportunities): trust, seniority and region gates, fit scoring, liveness re-checks (10 test files) | [Agent console](screenshots/V1-opportunities-agent-daily-runs.png) |
| **Marketing Studio + Blog Agent** | Faculty enter an event and up to three photos. The studio builds branded posts for Instagram, Facebook and LinkedIn with the official crest and colours. An admin approves them, and they publish immediately or at a scheduled time. The Blog Agent turns approved topics into articles behind a fact-check gate that blocks invented numbers about the college. This is work a college usually pays a design agency or a marketing team for. | **17 agent modules** (11 marketing, 6 blog). Approval is enforced in a [state machine](src/backend/marketing/state-machine.ts) with no direct path from review to published (14 test files). Publishing runs in sandbox mode until social accounts are connected | [`src/backend/marketing`](src/backend/marketing), [`src/app/admin/marketing-studio`](src/app/admin/marketing-studio) | [Studio](screenshots/V2-marketing-studio.png) · [Generated posts (sandbox)](screenshots/V2-marketing-generated-posts-sandbox.png) |
| **Placement Cell Agent** | The placement officer types a company or exam name, such as *TCS NQT* or *Infosys*. The agent researches its syllabus and pattern, builds a practice exam and a mock interview on the same topics, and emails both links to eligible students. **Prepare and email both** does all of this in one step. **Create exam draft** lets faculty inspect, edit and approve the paper first. The exams are proctored: fullscreen lock, tab-switch detection and a violation log. | **5 company packs, 194 generated questions.** Published papers have 54, 62 and 10 questions. Invitations stay in the email sandbox until email is switched to live | [`src/backend/placement`](src/backend/placement), [`src/app/placement-portal`](src/app/placement-portal) | [Placement console](screenshots/V3-placement-cell-agent-console.png) · [Student exams](screenshots/V3-student-company-practice-exams.png) |
| **AI mock interview** | **Rehearse**, our team's own interview app from before the hackathon, is built into the placement portal. Each student gets a role-specific interview. Follow-up questions are based on what they actually said, so the interview doesn't fall back on generic "tell me more" probes. Students can type or speak, with captions, and get feedback afterwards. | 8 dialogue tests in [`interview-dialogue.test.ts`](src/backend/placement/interview-dialogue.test.ts) | [`integrations/mock-interview`](integrations/mock-interview) (Rehearse) | [Interview room](screenshots/V4-ai-mock-interview-room.png) |

## Screenshots

| | |
|---|---|
| ![HOD review](screenshots/R1-2-hod-review-approve-edit-reject.png) **R1** HOD reviews the AI draft | ![Revision history](screenshots/R1-4-circular-record-who-and-when.png) **R1** Every step with user and time |
| ![Two students](screenshots/R2-2-matches-student-2-different-list.png) **R2** Ranked matches with reasons | ![Résumé](screenshots/R2-4-resume-score-and-3-improvements.png) **R2** Score /100 and three improvements |
| ![Telugu assistant](screenshots/R3-1-assistant-telugu-with-citation.png) **R3** Telugu answer with sources | ![Audit](screenshots/R4-4-admin-audit-log.png) **R4** Admin audit log |

All 32 screenshots, named by requirement (`V1`–`V4` for the extra agents), are in [`screenshots/`](screenshots/). Except two, they are produced by `node scripts/capture-screenshots.mjs`, which only reads pages and never publishes or sends anything. The interview room (`V4`) and the generated posts (`V2-…-sandbox`) come from earlier sandbox test runs.

## Run it — one command

Requirements: Node.js 22.9+, npm, Docker Desktop (the local Supabase stack runs in Docker).

```bash
npm install
npm run bridge:local
```

This starts the Docker Supabase stack on `127.0.0.1:54321`, applies the migrations, seeds the demo accounts and starts the web app on **http://127.0.0.1:3011** together with the background worker. On Windows, double-click **`start-campusbridge.cmd`** instead.

Open http://127.0.0.1:3011/login and choose a demo role (student, staff, HOD, admin). No password is typed. Without any API keys everything still works: drafts use the built-in template, and Telegram and email wait in a sandbox outbox at `/dashboard/channels`.

**Portable edition, no database to install:** `npm run campusbridge` (embedded PGlite) or `docker compose up --build`, then open http://localhost:3000/campusbridge. It implements the same R1–R5 in [`src/backend/campusbridge`](src/backend/campusbridge) and is documented in [docs/CAMPUSBRIDGE.md](docs/CAMPUSBRIDGE.md).

### Test commands

```bash
npm test                 # full Vitest suite (1,067 tests)
npm run bridge:check     # CampusBridge tests + coverage, P@5 benchmark, 30-question assistant benchmark
npm run bridge:e2e       # Playwright: all four roles end to end      (needs the demo running)
npm run bridge:flow      # staff → HOD → admin → scheduled publication (isolated sandbox demo only)
npm run bridge:screens   # Telugu/Hindi on every main screen at 360 px, axe critical checks
npm run bridge:perf      # assistant p50/p95 over HTTP and the 429 rate limit
npm run typecheck && npm run lint && npm run build
```

## Repository map

| Path | What it holds |
|---|---|
| `src/app/dashboard/*` | CampusBridge screens: circulars, matches, alerts, feedback, audit, access, channels |
| `src/app/api/bridge/*` | CampusBridge API routes (all wrapped by `bridgeApi()`) |
| `src/backend/bridge` | Server workflows: drafting, approval, publishing queue, Telegram, email, audit, rate limits |
| `src/shared/bridge` | Assistant retrieval, circular workflow rules, shared types |
| `src/backend/opportunities` | Opportunity feeds, trust gates, fit scoring, daily agent |
| `scripts/bridge-*.{mjs,ts}` | One-command start, worker, end-to-end, flow, phone-screen and performance checks |
| `supabase/migrations` | Database schema and Row Level Security policies |
| `src/backend/campusbridge`, `src/app/campusbridge` | Portable edition (PGlite / Docker Compose) |
| `docs/` | Architecture, requirement notes, verification reports |
| `scrape/`, `public/assets` | Public BVCITS source material and portal assets from Phase 1 (data, not code) |

### About the submission zip

The upload limit is 200 MB. The zip contains the full `.git` history (every commit, tag `phase2-final`) and all code, docs, tests and screenshots. Two Phase-1 data folders are left out of its working copy: `public/assets` (portal images) and `scrape/raw` (scraped source pages), 440 MB together. They are still in the git history, and one command restores them:

```bash
git sparse-checkout disable
```

## Team

Five members, one requirement area each ([team plan](docs/campusbridge/TEAM-PLAN.md)): R1 circulars · R2 opportunities · R3 assistant and Telegram · R4 security · R5 languages, accessibility and NFR.

---

## Running CampusBridge in detail

### Setup and run

Requirements: Node 22.9+, Docker Desktop (for the local Supabase stack).

```bash
npm install
npm run bridge:local          # Docker Supabase on 127.0.0.1:54321, migrations, demo seed,
                              # Next.js on http://127.0.0.1:3011 and the background worker
```

Open http://127.0.0.1:3011/login and use the demo buttons (student, staff, HOD, admin) —
no passwords are typed. `npm run bridge:local -- --setup-only` provisions without starting.

**Windows, one click:** double-click `start-campusbridge.cmd` in the project folder. It starts
Docker Desktop if needed, brings up the local database, then opens the web app and the worker
in two windows (with Gemini drafts from `.env.local`). Close those windows to stop.

`npm run bridge:local` runs fully offline: it clears the OpenAI and Gemini keys, so circular
drafts use the built-in template. To use Gemini drafts (keys from `.env.local`), start the two
processes yourself after the first setup, with Docker Desktop running:

```bash
node .data/local-supabase/demo.cjs   # web app on http://127.0.0.1:3011
npm run bridge:worker                # second terminal: scheduler, Telegram delivery and bot
```

The first run writes `.data/local-supabase/.env` (database secrets) and
`.data/local-supabase/app.env` (local keys for the app and worker). Both are git-ignored
and only ever point at the loopback stack.

### Environment variables

Web app: `.env.local` (copy `.env.example`) plus `.data/local-supabase/app.env`, which the
demo launcher also loads. Worker: `app.env` only — it never reads `.env.local`, so every
Telegram setting goes in `app.env`.

| Variable | Where | Purpose |
|---|---|---|
| `BRIDGE_DRAFT_PROVIDER` | `.env.local` | `gemini` to draft circulars with Gemini; unset uses the local template drafter |
| `GEMINI_API_KEY` | `.env.local` | Free-tier Google AI Studio key for circular drafts |
| `BRIDGE_GEMINI_MODEL` | `.env.local` | Optional comma-separated failover chain (default `gemini-3.1-flash-lite,gemini-2.5-flash-lite,gemini-2.5-flash`) |
| `BRIDGE_OLLAMA_MODEL` | `.env.local` | Optional local model at `127.0.0.1:11434` instead of Gemini |
| `CAMPUS_TELEGRAM_MODE` | `app.env` | `live` sends to Telegram; anything else keeps messages in the sandbox outbox |
| `TELEGRAM_BOT_TOKEN` | `app.env` | Bot token from @BotFather (free) |
| `TELEGRAM_CHAT_ID` | `app.env` | Default channel or group for published circulars |
| `TELEGRAM_CHAT_ID_STUDENTS`, `TELEGRAM_CHAT_ID_<DEPT>` | `app.env` | Optional per-audience channels, for example `TELEGRAM_CHAT_ID_CSE` |
| `CAMPUS_TELEGRAM_DEPARTMENT` | `app.env` | Department used for questions asked through the bot |
| `CAMPUS_TELEGRAM_POLLING` | `app.env` | `0` disables the worker's long-polling bot (use a webhook instead) |
| `TELEGRAM_WEBHOOK_SECRET` | `app.env` | Secret header checked by `/api/bridge/telegram` (webhook) and salt for hashed chat ids |
| `CAMPUS_PUBLIC_URL` | `app.env` | Public HTTPS portal URL for Telegram citations. With a local URL or no setting, the bot links to official college references. |

Without any of these the whole flow still works: drafts use the template, and channel
messages wait in the outbox at `/dashboard/channels`.

### Email notifications (Resend)

The worker emails students through [Resend](https://resend.com) (free plan: 100 emails a day):

- **Announcements** — tick *Also email it to the audience* when posting. Scheduled or draft
  announcements are emailed once they go live, to the chosen roles and department.
- **Circulars** — immediate and scheduled admin publications queue the approved copy for the department's students alongside Telegram. HOD approval alone sends nothing.
- **Company placement practice** — use **Prepare and email both** in the [Placement Admin Console](http://localhost:3011/placement-portal/admin). The company name drives the exam and mock interview. One invitation contains both links and goes to each active student in the selected audience with a verified email and email alerts on.
- **New matches** — once a day at most, a digest of new verified listings that are a 60 %+
  match for the student's skills, preferences and résumé.
- **Deadline reminders** — 3 days and 1 day before the deadline, for strong matches and for
  listings the student saved (not ones marked applied).

Students with accounts can switch off mail in **Profile → Email alerts**. Each message
has a stable key that Resend receives as its `Idempotency-Key`. Failed sends retry with backoff.
The admin page `/dashboard/channels` shows sent, queued and failed mail. **Send test email**
only processes that test message.

| Variable | Where | Purpose |
|---|---|---|
| `CAMPUS_EMAIL_MODE` | `app.env` | `live` sends through Resend; anything else records mail in the sandbox outbox |
| `RESEND_API_KEY` | `app.env` | A *sending access* key, ideally limited to your verified domain |
| `CAMPUS_EMAIL_FROM` | `app.env` | Sender, e.g. `"BVCITS CampusBridge <notifications@your-domain>"` (domain verified in Resend) |
| `CAMPUS_EMAIL_REDIRECT` | `app.env` | Redirect demo mail to a test inbox. Direct college circulars bypass this setting. |
| `CAMPUS_EMAIL_DAILY_LIMIT` | `app.env` | Stop sending after this many emails in 24 hours (default 90) |

Apply migration `0013_placement_practice.sql` before deploying. In a hosted installation, run `npm run bridge:worker -- --hosted-placement` with the same environment and persistent `.data/campusbridge` directory as the web app. For live placement email, set `CAMPUS_PUBLIC_URL` to the public HTTPS portal and `CAMPUS_EMAIL_MODE` to `live`. Leave `CAMPUS_EMAIL_REDIRECT` unset for direct student delivery. Localhost invitations stay in the sandbox outbox. Live company research and optional model feedback use the existing placement AI provider configuration.

The placement interview link opens the existing AI mock interview client from `integrations/mock-interview`. The portal forwards authenticated requests to the configured interview service and keeps the private invitation on the server. Set `REHEARSE_INVITE` to the value after `#/meet/` in the instructor's invitation and `REHEARSE_STUDENT_EMAILS` to the comma-separated approved student addresses. Administrators can also open the room. `npm run dev` and `npm run build` compile the interview client; run `npm run interview:build` if starting Next directly.

#### Direct college circulars on local Supabase

The local demo (`http://127.0.0.1:54321`) reads an optional private list from
`.data/local-supabase/circular-recipients.json`. Keep it out of Git. Example format

```json
[
  { "department": "CSE", "email": "ROLLNUMBER@bvcits.edu.in", "name": "Student name" }
]
```

With both Telegram and email in live mode, a live department publication sends one
individual email per eligible listed address **even when the demo redirect is on**.
The greeting uses the student profile name, optional list name or uppercase roll number.
Matching inactive accounts and students who disabled alerts are excluded. Listed students
without portal accounts can request removal through their department office.
Addresses added later don't receive past publications. Removing an entry stops pending
direct deliveries. The email includes the approved text and omits local-only portal links.
The worker retries email and Telegram independently. Check **Telegram, email & scheduler**
for direct delivery status. Restart the worker after updating its code or environment.

### Tests

```bash
npm test                 # full Vitest suite
npm run bridge:check     # CampusBridge unit tests with coverage (target ≥ 60 %),
                         # precision@5 on 20 profiles and the 30-question assistant benchmark
npm run bridge:flow      # check open HOD, admin and student tabs through scheduled publication
npm run bridge:e2e       # Playwright end-to-end run through the four roles
npm run bridge:screens   # Telugu/Hindi headings, 360 px no-sideways-scroll, axe critical checks
npm run bridge:perf      # assistant p95 under 5 s and 429 after the per-minute limit
```

The last four need the demo running (`npm run bridge:local`). Run `bridge:flow` only with
an isolated demo database and both Telegram and email set to sandbox on the web app
and worker. The test creates a sample circular. `BRIDGE_FLOW_PORT` selects the localhost
port (default 3011). Changing just the port still shares the same SQLite file with
workers using the same project URL and working directory.

### Demo script

1. Staff submit a notice under **Circulars → Request a circular**. Track its progress in
   **Circular history**.
2. The HOD reviews pending requests under **Circulars → Review staff requests**.
   They can edit a draft, return it with a reason, or approve it for admin publication.
   For a new department notice, the HOD can use **Create circular**, preview the
   wording and send that exact copy to the admin. **Published** shows notices
   visible to students. **History** tracks status, revisions and decisions.
3. In **Schedule publication**, the admin chooses **Publish now** or schedules a time
   in IST. Publication releases the notice to department students and queues Telegram
   and email delivery. Check the Telegram status in **Circular history**. Open queues,
   dashboards and circular lists check for updates every ten seconds while visible.
   Students can also find the latest published notices under **Announcements**.
4. Student → **Opportunities** (ranked by fit), **Résumé Optimizer** (quick score out of 100 with
   three improvements), **Ask CampusBridge** / the **AI assistant** button (the campus chat: try a
   Telugu or Hindi question — answers cite the college record and name the office when unsure),
   switch the language using the globe in the dashboard header and press **Listen**.
   On a phone, open the menu to find the language selector.
5. Telegram → ask **@bvcits_campus_bot** the same questions; published circulars appear in the
   department channel automatically at their scheduled time.
6. Admin → **Audit**: denied requests (403), rate limits (429) and every circular action.

## Public agent workspace (no sign-in)

Use Node.js 22 or newer and npm. From the repository root, run the following on a fresh checkout.

```sh
npm run demo
```

This installs the locked dependencies and starts Next.js. With dependencies already installed, use `npm run dev`. Open [the landing page](http://localhost:3000) or [the agent workspace](http://localhost:3000/agents). The demo runs without service keys. Supply sample data only.

### Three-minute walkthrough

1. Open **Try live demo**. Choose **Use example**, draft the circular and make an edit as HOD. Approve, publish and expand **Activity history**. Scheduling works while this tool is open and catches up when reopened. The staff and HOD roles, campus publication and Telegram outbox are local simulations. The draft uses a campus template.
2. Open **Opportunity Scout**. Compare Ananya and Kiran. Select **Check resume fit** on a match to move the requirements and that student's sample résumé into **Resume Coach**. Score it and inspect the three suggestions. The sample feeds use synthetic listings and deadlines. Import the optional calendar file for an alert three days before the example deadline.
3. In **Campus Assistant**, ask about MBA fees. Switch to Telugu, follow a campus link or listen to the answer. Unknown questions offer a college office contact. The web assistant retrieves existing campus information. Speech depends on available voices and optional speech services.
4. Use **Build an agent** to name and save a workflow with a default input. Reopen, edit or delete it in **My agents**. This creates a reusable configuration of one of the seven templates. Agent presets and demo circulars are shared by users of the same browser profile and origin. Keep personal data out of both.
5. Try a three-question **Placement Prep** exercise, plan a three-channel **Campaign** or turn a topic into a **Blog** outline. The dashboard offers English, Telugu and Hindi controls. Assistant answers support English and Telugu. Résumé scoring assumes English. Some sample content and the original campus portal remain in English.

### Verify the whole platform

```sh
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm start
```

The Playwright suite starts a local server or reuses the running app. Set `PLAYWRIGHT_PRODUCTION=1` after building to test a fresh local production server. Set `PLAYWRIGHT_BASE_URL` to test another local port and `PLAYWRIGHT_EXECUTABLE_PATH` to use a locally installed Chromium. Tests use isolated browser sessions. The opportunity ranking test measures precision at five on 20 hand-labelled synthetic profiles. The browser tests include a timed assistant request, keyboard navigation, accessibility checks, and a phone-width agent creation flow.

### Service connections

Copy [.env.example](.env.example) to `.env.local` only when connecting services. See [database setup](docs/SUPABASE.md) and [roles](docs/AUTH.md). Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for logins and `SUPABASE_SECRET_KEY` for privileged server features. Never expose the server secret to the browser.

- Access to the original Marketing Studio uses the campus administrator role when Supabase is configured. A studio PIN is an optional extra gate. Configure `ADMIN_SESSION_SECRET` alongside `ADMIN_PIN` for stable sessions across server restarts and instances. Previous PIN cookies require a fresh sign-in.
- Without Supabase or a PIN the legacy Studio runs only in local development. Keep local development on a trusted machine. The public seven-agent demo has no publishing credentials.
- Live opportunity discovery, publishing, platform speech services and the institutional portal have separate configuration. The demo does not send external announcements, run background messaging bots or persist student records. Its campus illustration is conceptual.

See [architecture](ARCHITECTURE.md) for the demo data flow and platform services.

---

## Existing BVCITS services

### Engineering decisions

Three decisions shape almost every file, and they are the ones worth arguing about.

**1. Models are never asked to check their own work.**
Asking a model whether its own article contains invented statistics gets a confident "no."
So the blog quality gate verifies prose by matching it against a grounded fact set
([`blog/agents/quality-agent.ts`](src/backend/marketing/blog/agents/quality-agent.ts)), not by a
second opinion from the same class of system. Fabricated figures about a real institution
are treated as correctness bugs, not style problems.

**2. LLM output is fenced structurally, not by prompting.**
The resume optimizer scores the model's rewrite against a deterministic rewrite *and*
against doing nothing, then keeps the best of the three
([`resume/pipeline.ts`](src/backend/resume/pipeline.ts)). An optimizer must never hand back
something worse than it was given — a prompt cannot guarantee that; scoring both candidates
against the same function can.

**3. Every gate is a pure function, so every gate is testable.**
The opportunity trust filter does no network I/O
([`opportunities/verify.ts`](src/backend/opportunities/verify.ts)) — reachability is injected.
That is what lets scam-detection rules be tested without hitting the internet.

---

### Underlying agent systems

### 1. Opportunities Agent — trust & safety for a student job feed

`src/backend/opportunities` · daily at 03:00 UTC (08:30 IST)

The daily agent reads public employer feeds, Unstop and CodeChef. With
`OPENAI_API_KEY` set, it also runs up to two web searches and five structured
extractions per run. These requests can incur API charges. Discovery uses public
listing data only. The portal calculates fit locally using student preferences,
department, year and the latest saved résumé. Fit is an estimate of overlap.
Students can edit these inputs under **My Profile → Skills and interests**.

#### Campus routes and sign-in

Open **3D Campus Map** from the dashboard or the public **About** menu.
“Where is CSC?” opens the CSE Block route in the campus assistant. A question
such as “Main Gate to CSE” starts at that landmark. **Ask AI** changes the
destination on the map. The same assistant accepts typed and spoken questions.

The supplied model covers ten outdoor landmarks. Paths, entrances, distances
and walking times are estimates. Check signs on site. The map has no indoor
or floor-level data. It works in 2D when WebGL 2 is unavailable.

Use HTTPS or localhost for device location. Position fixes stay in browser
memory and routes start at the nearest mapped path. The map offers a landmark
preview if permission is denied or the reading is stale, imprecise or off campus.
**Preview walk** follows a snapshot of the selected route. To update the model,
edit the points and paths in `src/frontend/campus-map/campus.ts` alongside the scene.

Sign-in carries the requested local path and filters across account creation.
If email confirmation is enabled, allow the deployment's `/auth/confirm` return
URL in Supabase. Set `ADMIN_SESSION_SECRET` consistently across Studio instances
when using an additional `ADMIN_PIN`.

For local checks run `node scripts/navigation-flow.mjs` and
`node scripts/campus-map-flow.mjs` against the demo on port 3011. These checks
use isolated browser profiles and simulated GPS. No live campus walk is implied.

#### Applying from the student portal

In **Opportunities**, **View details** shows eligibility, the source and the match
breakdown. **Apply now** opens the original employer page. Opening a link leaves
the application tracker unchanged.

**AI Auto Apply** is available for supported Lever, Greenhouse and Ashby jobs
and internships on this computer. Use the local development app on port 3011,
the local Supabase demo and an installed copy of Chrome. Other supported
listings and hosted deployments offer **AI draft** for manual submission.
The draft ranks relevant skills and résumé evidence locally. If a local
`BRIDGE_OLLAMA_MODEL` is configured, it can help select a relevant sentence.

1. Review the employer and role, then choose a résumé PDF up to 2 MiB.
   The portal fills the name, email, phone and location it finds, and drafts
   a note. Complete any missing required fields or use **Edit details** to
   correct the results. Scans without selectable text need manual entry.
   Choosing a file does not submit the application or change your profile.
   Changing or removing the file resets the draft and approval.
2. Approve this one application. A separate Chrome window fills recognized
   fields and attempts one submission on a compatible, complete form.
3. Choose **Continue to employer form** to answer extra questions, complete
   verification or review consent in Chrome. Close the prompt to cancel.
   The window stays open for up to 15 minutes. If a form is unsupported, copy the
   note and use the employer's own application link.
4. The tracker records a submission after an employer receipt or your explicit
   confirmation. For an uncertain outcome, use **Check status**, check the
   employer site and your email, and only reset if you know it was never sent.
   A tracker retry updates the tracker alone.

The local attempt log stores a per-student posting identifier, timestamp and
outcome. It does not store the PDF, contact fields or draft. The daily
discovery job never submits applications.

Run `npm run opportunities:daily` from the project directory with Node 22.9+
and Supabase credentials in `.env.local`. Use `-- --include-demo` to reuse the
public results in the isolated local Supabase instance when configured.
The Windows task **BVCITS Daily Opportunities** runs this command for the signed-in
user on this workstation. It requires internet access and a running local database
for the demo. The app server can be stopped. A Vercel deployment can instead use
the existing schedule in `vercel.json` with `CRON_SECRET` and the server keys set.
Administrators can inspect results and retry in **Opportunities Agent**.

Finds internships, hackathons and scholarships across an allowlist of ATS and career
domains, then decides which are safe to show a student. **The filter is deliberately biased
toward rejecting**: a student who misses one real opportunity loses one opportunity; a
student who pays ₹2,000 to a fake "placement drive" loses money and trust in the portal.

Three independent gates, because they answer three different questions:

| Gate | Question it asks | Module |
|---|---|---|
| Trust | Is the source legitimate? | `sources.ts` — domain tiers |
| Seniority | Is this actually student-level? | `verify.ts` |
| Region | Can *this* student physically apply? | `region.ts` |

The third gate exists because the first live runs published perfectly trustworthy,
perfectly student-level listings that were useless — NVIDIA Santa Clara, Meta Menlo Park,
SpaceX Hawthorne. Trustworthy, student-level and *reachable* are separate questions, and
nothing was asking the third one.

Operationally it is an accountable agent, not a script:

- **Liveness re-verification** — re-checks published rows and interprets what a response
  *means*. It does **not** retire on 403: corporate career sites answer an unknown
  User-Agent with 403 while serving browsers perfectly, so retiring on 403 would delete
  precisely the official sources the feed exists to carry.
- **Run ledger** — every sweep opens a row *before* doing any work, so a run that dies
  halfway is legible as a failure rather than vanishing as though the agent never woke up.
- **Soft retirement** — `retired_at` + `retired_reason`, never a delete. The row still
  matters for deduplication and for a student who already applied, so every removal stays
  auditable.
- **Closed-by-default cron** — an unset `CRON_SECRET` closes the route rather than opening
  it. The route fires dozens of outbound requests per call; unauthenticated it would be a
  denial-of-wallet hole.

Ranking is computed at read time from the student's profile, and returns its breakdown
alongside the total so the UI can *explain* a ranking instead of presenting a magic number.

### 2. Blog Agent — idea queue to published article

`src/backend/marketing/blog` · runs daily at 01:30 UTC

`topic-scout → outline → writer → seo → image → quality gate → publish`, with optional generation after a topic is approved.

The quality gate is the load-bearing part: deterministic checks for fabricated figures,
slop phrases and grounding violations. A `critical` issue blocks auto-publish and stops the
post in `NEEDS_REVIEW` with the issue shown to an admin, who can publish anyway — with
their name on the override.

Every post gets an image carrying the college crest, via a photo-then-brand-card fallback
chain. **Nothing generates a synthetic photograph**: an AI-imagined "students in a lab"
picture on a real college's blog is a fabricated depiction of a real place. A collage
detector keeps tiled "activity report" sheets out of the photo pool — one got through once
and rendered as a document scan with three GPS stamps showing.

### 3. Marketing Studio — multi-agent orchestration behind a hard approval gate

Open **Marketing Studio** from the campus Services page or at `/admin/marketing-studio`. Faculty can create a post, upload up to three event photos, generate the branded preview and submit that version. Administrators can return it with a note, approve and publish it immediately, or choose a future time. The Brand tab includes the crest, palette, creative prompt and an official poster reference. The studio composes the final graphics using the supplied photos and the actual BVCITS crest. OpenAI writes captions when `OPENAI_API_KEY` and `MARKETING_ROUTE_ALL=openai` (or `MARKETING_ROUTE_WRITING=openai`) are set on the server.

For hosted use, apply `supabase/migrations/0014_marketing_studio.sql` to create the private media bucket and store the submitted version. Use **Social accounts** to connect the intended channels, and configure their existing server-side credentials before setting `MOCK_SOCIAL_MODE=false`. The Vercel publishing schedule checks for due jobs every 15 minutes and uses `CRON_SECRET`. A self-hosted scheduler can make a `POST` request to `/api/marketing/worker` with the `x-worker-secret` header matching `MARKETING_WORKER_SECRET`. Approval and the selected media hashes are checked again when the scheduled job runs.

`src/backend/marketing` · 11,046 lines · 17 agent modules

A supervisor runs a nine-step pipeline (context → images → strategy → writing → seo →
creative → quality → approval → publishing), records every agent run, and enforces a
[state machine](src/backend/marketing/state-machine.ts) in which **`READY_FOR_REVIEW →
PUBLISHED` is deliberately absent**. The approval gate is enforced in the state machine
*and* re-enforced server-side at publish time, so the natural-language assistant cannot talk
its way past it. Any content edit after approval invalidates the approval.

### 4. Campus Assistant — grounded bilingual retrieval

`src/shared/campus-agent` · 2,071 lines

`normalise → resolve department → score topics → compose answer → carry context`.

The assistant retrieves campus facts first. OpenAI can phrase the answer in English
or Telugu and synthesize speech. The original answer remains available on failure.
Handles Telugu — which needs `\p{M}` combining marks in tokenization, not just `\p{L}`, or
the script silently shreds.

Conversation context carries the resolved department forward, so asking "CSE HOD ఎవరు?" then
just "ఫీజు ఎంత?" still means CSE — but only for topics where that is coherent. College-wide
figures deliberately do *not* inherit a department.

### 5. Resume Optimizer — before/after against one scoring function

`src/shared/resume` · 2,935 lines

`requirements → score(before) → optimize → score(after) → gap → evidence`.

Both scores come from the same function; that symmetry is the entire basis of the
improvement claim. The trust score is evidenced against the verbatim original text, so the
tool cannot claim experience the candidate never wrote.

---

## Also in here

- **Placement portal** (2,178 lines) — proctored online exams with violation tracking.
- **Results portal** (2,044 lines) — Excel upload → hall-ticket + DOB lookup.
- **Auth** — 8 portal-derived roles with a capability matrix, enforced in Postgres RLS.
- **`/experience`** — a scroll-driven 3D tour whose frames are generated by a small software
  renderer in `scripts/render-frames.mjs`, with no 3D dependency added.

---

## Run the full BVCITS platform

```bash
npm install
cp .env.example .env.local   # every key is documented in place
npm run dev                  # http://localhost:3000
npm run build                # production build
npm test
```

Node 22.9+. Next.js 16.3, React 19, TypeScript 5.7, Tailwind 3.4,
Supabase, Vitest.

Use the server-only OpenAI settings in `.env.example` for assistant replies, speech,
placement research and questions, résumé optimization, marketing, photo analysis,
blog illustrations and optional opportunity search. Keep credentials out of
`NEXT_PUBLIC_*` variables. Requests can send feature-specific inputs, such as
résumé text or resized event images, to the provider. AI configuration does
not enable automatic social publishing.

## Platform architecture notes

[`ARCHITECTURE.md`](ARCHITECTURE.md) — system diagram, agent pipelines, the state machine,
grounding strategy, and the failure mode each design decision was a response to.

Deeper specs live in [`docs/`](docs/): `AGENT-RULES.md` (read first), `BLOG-AGENT.md`,
`AUTH.md`, `SUPABASE.md`, `RESULTS-PORTAL.md`, `ROUTE-INVENTORY.md`, `DESIGN-SPEC.md`.

## Campus data and permissions

- This independent reconstruction uses material from a real institution. Confirm asset and branding permissions before public launch.
- `src/shared/data/departments.ts` still carries placeholder staff names for some departments. The
  real ones are in `real-departments.json` and are being migrated — that fabricated-name
  incident is what motivated the grounding rules above.
- CSE is fully populated; the other nine departments are at structural parity.
