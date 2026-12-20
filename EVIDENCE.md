# EVIDENCE — CampusBridge (Tech Pros · HWA26-EYXD)

Proof for every Phase-2 requirement: test results, measurements, logs and screenshots.
All numbers below come from runs on **20 Dec 2026** against the final code. The machine was Windows 11 with Node.js 26.7, the local Supabase stack in Docker and headless Chromium.
Raw logs are in [`docs/campusbridge/evidence/`](docs/campusbridge/evidence/). Screenshots are in [`screenshots/`](screenshots/).

## Summary

| Requirement | Target | Result | How to reproduce |
|---|---|---|---|
| R1.1 AI draft time | < 30 s | **8.7 s** Gemini draft in the live demo (audit row). 25 s hard budget in code, then a template fallback | Staff → Request a circular |
| R1.2 Approval gate | Nothing published without approval | Staff, other-department and self-approval rejected (test *enforces authorship, department, role and independent approval*) | `npm test` |
| R1.3 Scheduled publishing | Portal + Telegram at a set time | Scheduled for 11:46 IST → published, Telegram delivery queued ([record](screenshots/R1-4-circular-record-who-and-when.png)) | `npm run bridge:flow` (sandbox) |
| R1.4 Trail | User + time for every step | 5 revisions with user, role and IST time ([record](screenshots/R1-4-circular-record-who-and-when.png)) | Circulars → History |
| R2.1 Feeds | ≥ 3 | Greenhouse, Lever, Ashby, Unstop, CodeChef (+ allow-listed search) | `npm run opportunities:daily` |
| R2.2 Ranking quality | P@5 ≥ 0.6 on 20 profiles | **P@5 = 0.89** (20 profiles, 37 listings) | `npm run bridge:check` |
| R2.3 Reminders | 3 days before | 3-day in-app alerts, 3-day and 1-day emails, deduplicated | `npm test` (`jobs.test.ts`, `email.test.ts`) |
| R2.4 Résumé | Score /100 + 3 improvements | **82/100** with three specific improvements on the sample | Résumé → Try a sample |
| R3.2 Assistant accuracy | ≥ 85 % of 30 questions | **30/30 = 100 %**, both retrieval and web chat | `npm run bridge:check` |
| R3.1 / R3.3 Citations, hand-off | Sources + office contact | Every benchmark answer must cite the expected source and office | `ask.benchmark.test.ts` |
| R4.1 403 | Wrong role → 403 | `{"error":"Forbidden"}` for a student on an admin API, logged as `access.denied` | [screenshot](screenshots/R4-1-student-calling-admin-api-gets-403.png) |
| R4.2 429 | Rate limit | **HTTP 429 after 20 requests in one minute** | `npm run bridge:perf` |
| R4.4 Audit | Admin can view | `/dashboard/audit` lists request → approve → schedule → publish | [screenshot](screenshots/R4-4-admin-audit-log.png) |
| R5.1 / R5.3 Languages at 360 px | No sideways scroll; no critical issues | **74/74 checks at 360 px, 0 issues**: headings in Telugu or Hindi script, no sideways scroll, 0 critical axe violations | `npm run bridge:screens` |
| R5.3 Dashboards | axe | **0 critical** violations on the student, staff, HOD and admin dashboards | `npm run bridge:e2e` |
| NFR.1 Speed | Answer < 5 s | **p50 130 ms · p95 606 ms · max 606 ms** over HTTP (15 EN/TE/HI questions) | `npm run bridge:perf` |
| NFR.2 Coverage | ≥ 60 % | **92.1 % lines**, 89.0 % statements, 84.5 % branches, 94 % functions | `npm run bridge:check` |
| NFR.3 End to end | ≥ 1 flow | **25/25 role screens opened at 360 px, 0 failures** (Playwright, four roles) | `npm run bridge:e2e` |
| NFR.4 Setup | One command | `npm run bridge:local` / `start-campusbridge.cmd`; portable `docker compose up` | [README](README.md#run-it--one-command) |

## Build and code quality

| Check | Result |
|---|---|
| `npm run typecheck` (TypeScript strict) | **0 errors** |
| `npm run lint` (oxlint, react rules-of-hooks denied) | **0 errors**, 129 warnings (hook-dependency style hints) |
| `next build` (production) | **Compiled successfully**, 286 pages generated |
| `npm test` (Vitest, whole repository) | **80 files, 1,067 tests passed** in 37.7 s |
| `npm run bridge:check` (CampusBridge suite with coverage) | **15 files, 137 tests passed** |

## Coverage — `npm run bridge:check`

Scope: `src/backend/bridge/*.ts` and `src/shared/bridge/*.ts`, test files excluded. The gate is 60 %.

```
Statements   : 88.99% ( 1035/1163 )
Branches     : 84.49% ( 1068/1264 )
Functions    : 94%    ( 188/200 )
Lines        : 92.08% ( 849/922 )
```

Per-file table: [`docs/campusbridge/evidence/coverage-2026-12-20.txt`](docs/campusbridge/evidence/coverage-2026-12-20.txt).

## R2 — precision@5 on 20 labelled profiles

`src/backend/bridge/matches.benchmark.test.ts` ranks 37 listings for 20 hand-labelled synthetic students and counts the relevant listings in each top 5:

```
Precision@5 = 0.89 on 20 profiles and 37 listings.
Hits per profile: 4, 4, 4, 5, 4, 4, 5, 5, 5, 5, 3, 5, 5, 5, 4, 5, 4, 5, 5, 3
```

A second benchmark over the tool-preview sample set reports `Synthetic precision@5 for 20 profiles: 0.81`.

## R3 — 30-question assistant benchmark

`src/shared/bridge/ask.benchmark.test.ts` asks 30 questions in English, Telugu and Hindi. An answer counts as correct only if it is in the right language, contains the expected facts, cites the expected source and routes to the expected office.

```
R3 local retrieval { correct: 30, total: 30, accuracy: '100.0%', p95ms: 14.2, maxMs: 28.5, failures: [] }
R3 web chat        { correct: 30, total: 30, failures: [] }
```

## NFR.1 and R4.2 — `npm run bridge:perf`

The script signs in as the demo student on the running app, asks 15 questions over HTTP (5 English, 5 Telugu, 5 Hindi), then keeps calling until the limiter answers:

```
Assistant over HTTP · 15 questions (en/te/hi) · p50 130 ms · p95 606 ms · max 606 ms
Rate limit · HTTP 429 after 20 requests in one minute (limit 20 per user per endpoint).
```

## NFR.3 — `npm run bridge:e2e` (Playwright, four roles at 360 px)

For each of student, staff, HOD and admin, the test signs in with the demo button and skips the tour. It checks that the role sees exactly its own cards, then opens every card. It asks the assistant (a cited answer is required), scores the sample résumé, compares two students' matches, checks for sideways scroll and runs axe.

```
student dashboard axe · 0 critical
faculty dashboard axe · 0 critical
hod dashboard axe · 0 critical
admin dashboard axe · 0 critical
Language switching · Telugu, Hindi, English
Résumé feedback · sample score and three suggestions
CampusBridge · 25/25 role cards opened at 360px · 0 failures
```

Full log: [`docs/campusbridge/evidence/e2e-2026-12-20.txt`](docs/campusbridge/evidence/e2e-2026-12-20.txt).

## R5 — `npm run bridge:screens` (Telugu and Hindi, 360 px)

For every role's main screens in Telugu and in Hindi, the check confirms the heading is in the selected script and the page does not scroll sideways. It also requires zero critical axe violations.

```
student · 11 screens in Telugu and Hindi
faculty · 7 screens in Telugu and Hindi
hod · 5 screens in Telugu and Hindi
admin · 14 screens in Telugu and Hindi
Main screens · 74 checks at 360px · 0 issues
```

Log: [`docs/campusbridge/evidence/screens-2026-12-20.txt`](docs/campusbridge/evidence/screens-2026-12-20.txt).

## R1 — the live demo trail (MC-4, 20 Dec 2026)

From the admin audit log ([screenshot](screenshots/R4-4-admin-audit-log.png)) and the circular record ([screenshot](screenshots/R1-4-circular-record-who-and-when.png)):

| Time (IST) | User | Action |
|---|---|---|
| 11:38:50 | Demo Faculty · staff | `circular.request` CSE · v1 · **gemini draft in 8.7 s** |
| 11:39:46 | Demo HoD · hod | `circular.approve` CSE · v2 |
| 11:42:47 | Demo Administrator · admin | `circular.schedule` CSE · v3 |
| 11:44:39 | Demo Administrator · admin | `circular.schedule` CSE · v4, publish at 11:46 |
| 11:44:57 | Demo Administrator · admin | `circular.publish` CSE · v5, Telegram delivery queued |

Earlier circulars in the same history show **Sent to Telegram** after scheduled publication.

## Beyond Phase 2 — measured on the local demo database (20 Dec 2026)

Read-only counts from the local Supabase stack, plus the agent consoles ([screenshots](screenshots/)):

| Agent | Measurement |
|---|---|
| Opportunities Agent, daily run 08:30 IST | 63 pages from 5 sources (Greenhouse, Unstop, Ashby, Lever, CodeChef) in **16.6 s**: 53 extracted, **48 verified, 5 rejected**, 0 duplicates, 18 older links re-checked. Earlier runs: 44 pages in 9.0 s and 55 pages in 8.3 s |
| Opportunities feed | **66 live, verified opportunities** shown to students ([console](screenshots/V1-opportunities-agent-daily-runs.png)) |
| Placement Cell Agent | **5 company packs** (TCS NQT, Infosys and others) with **194 generated questions**. The published papers have 54, 62 and 10 questions. Invitations were queued in the email sandbox ([console](screenshots/V3-placement-cell-agent-console.png)) |
| Marketing Studio | Branded Instagram, Facebook and LinkedIn posts generated from one event in sandbox mode ("Simulated upload complete"), as in this [example](screenshots/V2-marketing-generated-posts-sandbox.png) |
| Tests for these agents | 10 opportunity, 14 marketing and 4 placement test files, all part of the 1,067 passing tests |

## Earlier verification reports

- [`docs/CampusBridge-R3-R5-verification.md`](docs/CampusBridge-R3-R5-verification.md) (19 Dec): 30/30 live assistant replies, 403 for staff, cross-department and self-approval, 429 on request 21, and 74/74 mobile checks with zero critical axe findings. It lists the issues found before the fixes and the retest results after them.
- Portable edition (`/campusbridge`): [`eval-results.md`](docs/campusbridge/evidence/eval-results.md) (P@5 = 0.95, 30/30) and [`lighthouse-360px.md`](docs/campusbridge/evidence/lighthouse-360px.md) (Lighthouse Accessibility 100 on 8 screens at 360 px).

## Limits we state openly

- Automated browser checks confirm that Telugu and Hindi audio is produced and decoded. Playback through a physical speaker is not covered by an automated test.
- Telegram and email run live only with a bot token and a Resend key. Without them, messages wait in the sandbox outbox at `/dashboard/channels`, which is how the tests run.
- All accounts, résumés and student profiles are synthetic. Assistant answers cite public pages of bvcits.edu.in.
