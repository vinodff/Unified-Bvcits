# Team plan — Tech Pros (HWA26-EYXD), Phase 2

For MC-1 (18 Dec, 10 PM). The code for every requirement exists; the plan below is about
each member **owning, understanding, demoing and improving** one area, and committing
their own work before each Mentor Connect (rule: ≥ 1 commit per member per MC).

| Member | Owns | Files to know cold | Before MC-2 (19 Dec 11 AM) | Before MC-3 (19 Dec 9 PM) |
|---|---|---|---|---|
| 1 | R1 circulars | `circulars/drafter.ts`, `format.ts`, `state.ts`, `service.ts`, `scheduler.ts` | Add `GEMINI_API_KEY`, test real AI drafts; set up the Telegram bot + channel | Polish the circular page; record the R1 part of the video |
| 2 | R2 opportunities | `opportunities/feeds/*`, `ingest.ts`, `matcher.ts`, `eval-data.ts` | `npm run cb:feeds` with internet — fix any feed that fails; review eval labels | Add the placement cell's real sheet (`CB_CURATED_SHEET_URL`) |
| 3 | R3 assistant + Telegram | `assistant/*`, `scripts/campusbridge-telegram-bot.mjs` | Add 2–3 real campus documents to `data/campusbridge/campus-docs/` | Telegram demo; extend the 30 questions if mentors ask |
| 4 | R4 security | `api.ts`, `auth.ts`, `roles.ts`, `rate-limit.ts`, `audit.ts`, `redact.ts` | Walk the 403 / 429 / audit demo | Explain every status code in `security.test.ts` |
| 5 | R5 + NFR | `src/app/campusbridge/*`, `src/frontend/components/campusbridge/*`, `src/shared/campusbridge/i18n/*`, Docker, tests | Native-speaker review of `te.ts` / `hi.ts`; Lighthouse on a real phone | `docker compose up` on a clean machine; perf + coverage screenshots; README |

## Mentor Connect checklist

- **MC-1** — architecture diagram (`docs/campusbridge/architecture.png`), this plan, requirement table in `docs/CAMPUSBRIDGE.md`.
- **MC-2 (R1, R2)** — live: request → approve → publish → history; two students' matches; resume score; `npm run cb:eval` (P@5).
- **MC-3 (R3, R4 + R1/R2 complete)** — Telugu + English questions with sources, hand-off, Telegram bot; two roles, 403, 429, audit log.
- **MC-4 (final)** — everything, Lighthouse at 360 px, `npm run cb:test`, `npm run cb:perf`, one-command start; tag `phase2-final`.

## Submission checklist

- [ ] `git tag phase2-final && git push --tags`
- [ ] README → `docs/CAMPUSBRIDGE.md` (run steps, env vars, test commands) and the one-page diagram
- [ ] Test evidence: `coverage/campusbridge/index.html` screenshot, `docs/campusbridge/evidence/*.md`
- [ ] 3-minute demo video (script in `docs/CAMPUSBRIDGE.md`)
