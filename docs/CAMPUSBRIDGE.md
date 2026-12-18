# CampusBridge — Phase-2 (HackWithAditya 2026, Team Tech Pros · HWA26-EYXD)

Agentic campus workflows built on BVCITS 2.0: **approval-driven circulars**,
**opportunity matching with reminders and resume feedback**, and a **grounded
Telugu–English (and Hindi) campus assistant** on the web and Telegram — with
role-based access, rate limits, an audit trail, and an accessible phone-first UI.

![Architecture](campusbridge/architecture.png)

---

## Run it — one command

**Option A — no Docker (recommended for the demo laptop)**

```bash
npm run campusbridge          # installs deps if needed, creates .env.local secrets, starts the app
# open http://localhost:3000/campusbridge
```

No database to install: without `DATABASE_URL` the app uses **PGlite** (PostgreSQL
compiled to WebAssembly) stored in `.data/campusbridge-db`, and seeds the demo
accounts on first start. `npm run campusbridge:prod` builds and runs the production server.

**Option B — Docker (clean machine)**

```bash
docker compose up --build
# open http://localhost:3000/campusbridge
```

Starts PostgreSQL 16 and the app. Put secrets in a `.env` file next to
`docker-compose.yml` (never committed). Without one the app still starts with a
temporary session secret and Telegram in sandbox mode.

### Demo accounts (fictional — no real personal data)

Password for all: `CampusBridge@2026` (change with `CB_DEMO_PASSWORD`; hide the list with `CB_DEMO_LOGINS=0`).

| Role | Email | Use it to show |
|---|---|---|
| Staff | `staff.cse@example.com` | Request a circular (AI draft) |
| HOD | `hod.cse@example.com` | Approve / edit / reject, publish |
| HOD (other dept) | `hod.ece@example.com` | Cannot see or approve CSE circulars |
| Student | `ananya.cse@example.com` | Web-dev matches, reminders, resume score |
| Student | `ravi.ece@example.com` | Robotics/IoT matches (a different list) |
| Admin | `admin@example.com` | Audit log, feeds, scheduler, Telegram outbox |

---

## Requirement → where it is → how to prove it

Server logic lives in `src/backend/campusbridge/` (paths below are relative to it unless they say
`shared/…`, which means `src/shared/campusbridge/`). Screens are in
`src/frontend/components/campusbridge/`, pages in `src/app/campusbridge/`, API routes in `src/app/api/cb/`.

| Req | What we built | Code | Evidence |
|---|---|---|---|
| **R1.1** draft in college format < 30 s | Gemini → Groq, 20 s budget, output validated (dates/venue verbatim, no placeholders or invented numbers); deterministic template otherwise. Letterhead, Ref. No., signatory added in code. | `circulars/drafter.ts`, `shared/…/circulars/format.ts` | `draftMs` stored and shown on every circular; test `flow.integration.test.ts` |
| **R1.2** nothing published without approval | State machine with **no edge to PUBLISHED except through APPROVED**; publisher re-checks `approved_by`; edit after approval voids it; only the department HOD approves, never the requester | `shared/…/circulars/state.ts`, `circulars/service.ts` | `circulars-unit.test.ts`, `flow.integration.test.ts` |
| **R1.3** portal + Telegram at a scheduled time | Scheduler every 20 s (`src/instrumentation.ts`) claims due rows atomically and publishes to the portal and a Telegram channel (live with a bot token, sandbox outbox otherwise) | `scheduler.ts`, `telegram.ts` | Admin → Telegram outbox; test checks it waits until `publish_at` and publishes once |
| **R1.4** every edit and approval with user + time | `cb_circular_events` (with before/after of each edit) + `cb_audit_log` | `circulars/service.ts`, `audit.ts` | Circular page → History |
| **R2.1** ≥ 3 feeds | Unstop (public JSON), Devpost (JSON), any RSS/Atom (`CB_RSS_FEEDS`, e.g. Internshala-style), placement-cell sheet (CSV file or published Google Sheet) — each isolated with a run log | `opportunities/feeds/*`, `ingest.ts` | `npm run cb:feeds`; Admin → Opportunity feeds |
| **R2.2** ranked list, P@5 ≥ 0.6 on 20 profiles | Eligibility filter + BM25 with concept expansion + concept cosine + kind/urgency bonus, with reasons | `opportunities/matcher.ts` | `npm run cb:eval` → **P@5 = 0.95** (`docs/campusbridge/evidence/eval-results.md`) |
| **R2.3** reminders 3 days before | Exactly 3 calendar days (IST) before the deadline, for saved items and strong matches; in-app + Telegram DM; unique key ⇒ once | `opportunities/service.ts` | test "sends a deadline reminder exactly 3 days before, once"; Home → Alerts |
| **R2.4** resume score /100 + 3 improvements | Reuses the project's resume scoring; quotes the weakest bullet, names missing skills; text not stored | `resume-feedback.ts` | Resume screen; tests |
| **R3.1** answers from campus documents with citations | Passages from the grounded knowledge base (EN/TE/HI), every published circular, and any `data/campusbridge/campus-docs/*.md` | `assistant/corpus.ts`, `assistant/answer.ts` | Ask screen → Sources |
| **R3.2** ≥ 85% on 30 questions | 15 English + 15 Telugu, auto-graded (answer text + cited document, or correct hand-off) | `assistant/eval-data.ts` | `npm run cb:eval` → **30/30** |
| **R3.3** hand over when unsure | idf-weighted coverage gate; office routing with phone, email, hours | `assistant/offices.ts` | Ask "లైబ్రరీ ఫైన్ ఎంత?" |
| **R3.4** web + Telegram | Same handler for `/api/cb/telegram/webhook` and the local poller | `assistant/telegram-bot.ts`, `scripts/campusbridge-telegram-bot.mjs` | `npm run cb:telegram` |
| **R4.1** 4 roles, 403 on wrong role | Permission matrix; `apiRoute()` returns 401/403 before any handler runs | `shared/…/roles.ts`, `api.ts` | `security.test.ts` |
| **R4.2** validation, 429, no crashes | zod on every write; sliding-window limits per IP and per account; 500 JSON with request id | `validation.ts`, `rate-limit.ts`, `api.ts` | `security.test.ts` |
| **R4.3** protected data | bcrypt; secrets only in env; whitelist mappers never serialise phone / roll no. / hash / chat id; logger redacts | `users.ts`, `auth.ts`, `redact.ts` | `security.test.ts` asserts on raw responses |
| **R4.4** audit log for admin | `cb_audit_log` (who, when, action, outcome, hashed IP) incl. denied and rate-limited attempts | `audit.ts` | Admin → Audit log |
| **R5.1** EN/TE/HI, no hard-coded English | 276 UI strings in each language, parity test | `shared/campusbridge/i18n/*` | `i18n.test.ts` |
| **R5.2** read aloud | Web Speech API voice for te-IN/hi-IN, server neural TTS fallback | `frontend/components/campusbridge/core.tsx`, `/api/cb/tts` | Listen buttons |
| **R5.3** 360 px, Lighthouse ≥ 90 | Phone-first layout, bottom tab bar | `src/app/campusbridge/*` | **Accessibility 100** on 8 screens (`evidence/lighthouse-360px.md`) |
| **R5.4** ≤ 5-step replayable onboarding | 5 steps, focus-trapped dialog, "Replay tour" in the top bar | `frontend/components/campusbridge/ui.tsx` | first visit / Replay tour |
| **NFR.1** answer < 5 s | Extractive answers in ms; optional LLM pass has a 3 s budget | `assistant/answer.ts` | `npm run cb:perf` (p95 50 ms, max 66 ms locally) |
| **NFR.2/3** tests ≥ 60% + e2e | 69 tests incl. an end-to-end flow through the real route handlers and a real Postgres | `src/backend/campusbridge/__tests__` | `npm run cb:test` → **~90% line coverage** |
| **NFR.4** one command + README | `npm run campusbridge` / `docker compose up` | this file | — |

---

## Commands

| Command | What it does |
|---|---|
| `npm run campusbridge` | One-command start (dev). `campusbridge:prod` for build + start |
| `npm run cb:test` | CampusBridge tests with coverage (gate: 60% lines). Report in `coverage/campusbridge/` |
| `npm run cb:eval` | P@5 for matching + 30-question assistant accuracy; writes `docs/campusbridge/evidence/eval-results.md` |
| `npm run cb:perf` | Load test against a running server: p50/p95/max assistant latency (`CB_URL` to change target) |
| `npm run cb:feeds` | Pulls every feed into a throwaway DB and prints what each returned |
| `npm run cb:telegram` | Runs the Telegram bot locally (long-polling, no public URL needed) |
| `npm test` | The whole repo's test suite |

To run the CampusBridge tests against a real PostgreSQL instead of PGlite:
`CB_TEST_DATABASE_URL=postgres://user:pass@localhost:5432/cbtest npx vitest run src/backend/campusbridge --no-file-parallelism`

---

## Environment variables

All optional for the demo; `npm run campusbridge` generates the secrets. Full list with comments in `.env.example`.

| Variable | Purpose |
|---|---|
| `CB_JWT_SECRET` | Signs session cookies (required in production) |
| `DATABASE_URL` | PostgreSQL. Empty → PGlite in `.data/campusbridge-db` |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | AI drafting / phrasing (free tiers). Without them, templates are used |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHANNEL_ID`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_USERNAME` | Telegram channel, bot and webhook auth. Without a token → sandbox outbox |
| `CB_PUBLIC_URL` | Base URL for "read on the portal" links in Telegram |
| `CB_RSS_FEEDS`, `CB_CURATED_SHEET_URL`, `CB_FEEDS_AUTO` | Extra feeds, the placement cell's Google Sheet, daily auto refresh |
| `CRON_SECRET` | Lets an external cron call `POST /api/cb/scheduler/tick` |
| `CB_SCHEDULER`, `CB_SCHEDULER_INTERVAL_MS` | `off` disables the in-process scheduler; interval (default 20 s) |
| `CB_DEMO_LOGINS`, `CB_DEMO_PASSWORD` | Demo account list on the sign-in page |
| `CB_OFFICE_CONTACTS` | Per-office phone/email for hand-offs (JSON) |

### Telegram in 3 minutes
1. Telegram → **@BotFather** → `/newbot` → copy the token into `TELEGRAM_BOT_TOKEN`.
2. Create a channel, add the bot as an **admin**, set `TELEGRAM_CHANNEL_ID=@your_channel_name`.
3. Restart the app and run `npm run cb:telegram` in a second terminal. Message the bot; publish a circular.
4. Students: Profile → **Get a link code** → send `/link 123456` to the bot to receive reminders.

---

## 3-minute demo script

1. **R5** Open on a phone-width window → tour appears → pick **తెలుగు** → finish. Replay tour from the top bar.
2. **R1** Sign in as `staff.cse` → Circulars → fill the form → **Draft with AI** → the circular appears in the college format with "Drafted in N s".
3. Sign in as `hod.ece` → it is not even visible (another department). Sign in as `hod.cse` → **Review** → Edit the subject → **Approve and schedule** for 1 minute ahead → wait for the scheduler (or **Publish now**) → stamp turns *Published*, Telegram line shows the channel result → **History** shows every step with user and time.
4. **R2** Sign in as `ananya.cse`, then `ravi.ece` → Opportunities: two different ranked lists with reasons → Save one → Home → Alerts shows 3-day reminders. Resume → paste → score /100 + three fixes → **Listen**.
5. **R3** Ask "CSE ఫీజు ఎంత?" and "Who is the ECE HOD?" (sources shown) → "లైబ్రరీ ఫైన్ ఎంత?" → hand-off card with phone/email. Same question on Telegram.
6. **R4** As a student, try opening `/api/cb/audit` → 403. Wrong password 6 times → 429. Admin → Audit log shows the denials, the approval and the publication.
7. **NFR** `npm run cb:test`, `npm run cb:eval`, `npm run cb:perf`.

---

## Design decisions worth defending to a mentor

- **Why not FastAPI as suggested?** The Phase-1 abstract builds on BVCITS 2.0, a Next.js app. Adding a second
  server would double deployment and auth. The suggested tools' *roles* are all covered: PostgreSQL, a
  Telegram bot, rate limiting, bcrypt, an audit table, i18n, TTS, Lighthouse, Docker Compose.
- **Why a separate CampusBridge login instead of the existing Supabase auth?** The spec needs exactly
  student / staff / HOD / admin and a one-command start on a clean machine. A local JWT + bcrypt layer
  on PostgreSQL works offline and in Docker without a Supabase project or keys.
- **Why extractive answers instead of letting the model write them?** A wrong fee or HOD name is a
  factual claim about real people. The model may only re-phrase, and is discarded if any number changes.
- **Why BM25 + concepts instead of sentence-transformers?** It runs in milliseconds with no model
  download, every ranking is explainable, and it already measures P@5 = 0.95. Embeddings are a drop-in
  re-ranker later (`matcher.ts` keeps the breakdown so a third signal can be added).
- **Why is the curated sheet marked "Sample"?** Its programmes and links are real, but deadlines are
  illustrative so the demo always has upcoming dates. Replace it with the placement cell's sheet.

## Honest limits

- Live Unstop/Devpost parsing is built from their public JSON shapes and covered by fixture tests, but
  could not be exercised from the build environment (no internet there). **Run `npm run cb:feeds` once on
  your laptop** and check all feeds report OK.
- BVCITS publishes one public phone line and email; office hand-offs route through it until the college
  provides office extensions (`CB_OFFICE_CONTACTS`).
- Rate limits are per server process (fine for one instance; use Redis if you scale out). Deploy behind a
  proxy that sets `X-Forwarded-For` so per-IP limits see real client addresses.
- The matching and assistant evaluation sets were written by us; review the labels in
  `opportunities/eval-data.ts` and `assistant/eval-data.ts` so every member can defend them.
