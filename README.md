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

`src/backend/opportunities` · 3,646 lines · runs daily at 03:00 UTC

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

Answers are composed from a grounded knowledge base rather than generated, because a college
assistant inventing a fee amount or an HOD's name is a factual claim about real people.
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
