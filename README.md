# CampusBridge

**Tech Pros · HackWithAditya 2026**

CampusBridge puts seven campus workflows on one dashboard. A student can take a shortlisted opportunity straight into a résumé review. Staff can rehearse circular approval and see a history of each version. The product reuses the BVCITS campus platform and keeps academic records in a separate signed-in area.

> **New to the team?** Read [TEAM-GUIDE.md](TEAM-GUIDE.md) for setup, the folder layout and who works where. All other docs are listed in [docs/README.md](docs/README.md).

> **Phase-2 requirements (R1–R5, NFR)** run as a full-stack app at `/campusbridge`: circulars with HOD
> approval and scheduled publishing to the portal and Telegram, opportunity matching with 3-day
> reminders and resume feedback, a cited Telugu–English assistant, four roles with rate limits and an
> audit log. Start it with `npm run campusbridge` (or `docker compose up --build`); details in
> [docs/CAMPUSBRIDGE.md](docs/CAMPUSBRIDGE.md).

## Start the demo

Use Node.js 22 or newer and npm. From the repository root, run the following on a fresh checkout.

```sh
npm run demo
```

This installs the locked dependencies and starts Next.js. With dependencies already installed, use `npm run dev`. Open [the landing page](http://localhost:3000) or [the dashboard](http://localhost:3000/dashboard). The demo runs without service keys. Supply sample data only.

## Three-minute walkthrough

1. Open **Try live demo**. Choose **Use example**, draft the circular and make an edit as HOD. Approve, publish and expand **Activity history**. Scheduling works while this tool is open and catches up when reopened. The staff and HOD roles, campus publication and Telegram outbox are local simulations. The draft uses a campus template.
2. Open **Opportunity Scout**. Compare Ananya and Kiran. Select **Check resume fit** on a match to move the requirements and that student's sample résumé into **Resume Coach**. Score it and inspect the three suggestions. The sample feeds use synthetic listings and deadlines. Import the optional calendar file for an alert three days before the example deadline.
3. In **Campus Assistant**, ask about MBA fees. Switch to Telugu, follow a campus link or listen to the answer. Unknown questions offer a college office contact. The web assistant retrieves existing campus information. Speech depends on available voices and optional speech services.
4. Use **Build an agent** to name and save a workflow with a default input. Reopen, edit or delete it in **My agents**. This creates a reusable configuration of one of the seven templates. Agent presets and demo circulars are shared by users of the same browser profile and origin. Keep personal data out of both.
5. Try a three-question **Placement Prep** exercise, plan a three-channel **Campaign** or turn a topic into a **Blog** outline. The dashboard offers English, Telugu and Hindi controls. Assistant answers support English and Telugu. Résumé scoring assumes English. Some sample content and the original campus portal remain in English.

## Project map

| Path | Responsibility |
| --- | --- |
| `src/app` | Next.js routes, server actions and HTTP handlers in `api/` |
| `src/app/(bridge)/dashboard` | Public dashboard at `/dashboard` |
| `src/app/dashboard` | Session-gated campus services, including `/dashboard/services` |
| `src/frontend` | React UI, styles, browser hooks and client integrations |
| `src/backend` | Server workflows, providers, storage and authentication |
| `src/shared` | Shared types, campus data, pure scoring and workflow rules |
| `src/proxy.ts` | Session refresh and access checks for private routes |
| `supabase/migrations` | Database schema and policies |
| `scripts`, `tests/e2e` | Maintenance, sample data, and browser journeys |
| `public/bridge` | Original illustrated campus and agent icons for the demo |
| `scrape`, `public/assets` | Historical campus source material and portal assets |

The institutional homepage is at `/campus`. The **Portals** menu groups the seven audiences. **Directory** opens `/others`. Use **Campus services** on the dashboard to access your account when signed in.

## Verify

```sh
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm start
```

The Playwright suite starts a local server or reuses the running app. Set `PLAYWRIGHT_PRODUCTION=1` after building to test a fresh local production server. Set `PLAYWRIGHT_BASE_URL` to test another local port and `PLAYWRIGHT_EXECUTABLE_PATH` to use a locally installed Chromium. Tests use isolated browser sessions. The opportunity ranking test measures precision at five on 20 hand-labelled synthetic profiles. The browser tests include a timed assistant request, keyboard navigation, accessibility checks, and a phone-width agent creation flow.

## Service connections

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

## CampusBridge (hackathon phase 2) — one command

CampusBridge is the role-based layer on top of the dashboard: approval-driven circulars (R1),
opportunity matching with deadline reminders and résumé scoring (R2), a cited bilingual
assistant on the web and Telegram (R3), role/rate-limit/audit security (R4), and English,
Telugu and Hindi on every main screen with read-aloud and 360 px layouts (R5).
Everything runs on free tiers or local sandboxes; no real money and no
real personal data — the seed creates demo accounts only.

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

---

## Run it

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

## Architecture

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
