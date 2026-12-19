# CampusBridge verification for R3–R5

19 December 2026 · Local working tree · http://localhost:3011 · Local Supabase and Chrome

## Retest after fixes

| Requirement | Retest result |
| --- | --- |
| R3 · Bilingual assistant | **30/30** live replies matched the expected campus facts, citations and handoffs. The Telugu B.Tech fee uses the same recorded amount in text and speech. |
| R4 · Access and data protection | Integration tests confirmed that staff approval, cross-department approval and self-approval each returned **403** and recorded the attempted action. The live rate limiter returned **429** on request 21. |
| R5 · Languages and accessibility | **74/74** mobile checks passed at 360 px with zero critical axe findings. The three-step first-run tour, profile replay, translated signup and walking directions, and Telugu and Hindi dashboard audio passed browser checks. |

- The latest circular citation matched the signed-in student's feed. Tests also covered signed-out and cross-department requests. The assistant cited the original PDF page for infrastructure facts. Unverified exam deadlines go to the examination cell.
- Telegram uses a public HTTPS portal URL when configured. The local bot uses official college reference links and resumed polling. Simulated delivery verified the links. A live phone round trip remains unverified.
- **913 tests across 67 files** passed. The dashboard browser suite opened **25/25** role cards. The authenticated assistant measured **384 ms p95** on a 15-question rerun. An earlier run under concurrent browser tests measured **7.06 s p95** on the development server.
- The browser decoded Telugu and Hindi Listen audio with device voices disabled. Private circular drafts still use an installed voice. Physical speaker playback remains unverified.

## Baseline before fixes

The results below record the original findings for comparison.

| Requirement | Result | Evidence |
| --- | --- | --- |
| R3 · Bilingual assistant | Partial | Both local checks passed 30/30. The live API matched 25/30 against the same expected text, below the target of 26. |
| R4 · Access and data protection | Core checks passed, audit gaps remain | All four role views behaved as expected. Student approval returned 403. Request 21 returned 429. Admin could inspect the denial. |
| R5 · Languages and accessibility | Incomplete | Language switching worked. The main 360 px scan passed 72/74 checks with no critical axe findings. Onboarding and replay are absent. |

## R3 · Bilingual campus assistant

**A student could hear the wrong fee.** For “బీటెక్ ఫీజు ఎంత?” the generated Telugu lead said “ముప్పై మూడు వేల” (₹33,000). The detail matched the [bundled fee record](../src/shared/data/bvcits-bot-knowledge.ts#L299) of ₹43,000. The response also uses the generated lead for speech. The [number check](../src/app/api/assistant/route.ts#L106) checks digits and misses amounts written in words. Use the verified amount directly in both the answer and spoken text. Confirm current amounts with the college before the demo.

| Test on the same [30 questions](../src/shared/bridge/ask.benchmark.test.ts#L10) | English | Telugu | Hindi | Total |
| --- | ---: | ---: | ---: | ---: |
| Local retrieval | 13/13 | 13/13 | 4/4 | 30/30 |
| Local web answer function | 13/13 | 13/13 | 4/4 | 30/30 |
| Live `POST /api/assistant` | 11/13 | 10/13 | 4/4 | 25/30 |

The live check looked for expected text across the reply, detail and office contact, plus the expected source and handoff. All 30 matched the source and handoff expectations. Two answers omitted route stops, two rephrased the expected seat or faculty count and one used Telugu spellings for English stop names. The fee contradiction passed the text check because the detail contained the correct figure. **25/30 measures text matches. Independent factual accuracy remains unverified.** Generated wording can vary between runs.

- Chat opened in English. Switching to Telugu and asking about hostel fees displayed ₹55,000. Clicking the citation opened the matching fee section. The English counselling code matched its source.
- The brief’s Telugu exam fee deadline question referred the student to the examination cell. An unsupported weather question returned a college office contact.
- [Retrieval](../src/shared/bridge/ask.ts#L36) uses bundled college records. [Citations](../src/app/campus-records/page.tsx#L23) open sections of those records. The test did not establish retrieval from current circulars or original document pages.
- Telegram authenticated successfully. Polling passed a simulated test. The [bot](../src/backend/bridge/telegram.ts#L18) builds citation links with a localhost base, so students cannot open them on their phones. A public base URL and a real phone round trip remain to be verified. No Telegram message was sent for this check.

## R4 · Role-based access and data protection

Observed HTTP status codes for the four signed-in demo accounts on `GET /api/bridge/circulars?view=…`.

| Role | Published | Review | Schedule | History |
| --- | ---: | ---: | ---: | ---: |
| Student | 200 | 403 | 403 | 403 |
| Staff | 200 | 403 | 403 | 200 |
| HOD | 200 | 200 | 403 | 200 |
| Admin | 200 | 403 | 200 | 200 |

- Signed-out access returned 401. A student approval attempt with a nonexistent ID returned 403. The student was redirected from the audit page. The admin saw student denials and existing request, approval and publication entries.
- The [isolated integration test](../src/backend/bridge/circulars-api.test.ts#L53) passed staff request, HOD approval, admin publication and student visibility. No real circular was approved, published or emailed.
- A blank assistant query returned 400. Tests covered malformed and oversized requests. The authenticated assistant returned 429 after 20 requests in a minute. The brief’s five-request limit was illustrative.
- All five local password accounts had bcrypt-format hashes. A read-only database check under the student role showed one own profile and zero other profiles. Attendance, results and fees returned only that student’s records. The database has one student, limiting proof of isolation between two students.
- **Audit gap** — [route checks](../src/backend/bridge/server.ts#L60) record generic denials. Some [action checks](../src/backend/bridge/circulars.ts#L248), including self-approval or another department’s approval, return 403 without recording the attempted action. This review did not cover every response or log for sensitive data.

## R5 · Multilingual and accessible interface

- The compact picker switched the dashboard to Telugu, Hindi and English. Signup and map instructions still contain English-only text. Some Hindi chat cards use English.
- The [main scan](../scripts/bridge-screens.mjs) tested 37 role and page combinations in Telugu and Hindi at 360 × 800. Only the [résumé form](../src/app/dashboard/resume/optimizer.tsx#L77) overflowed, reaching 369 px in Telugu and 362 px in Hindi. English measured 360 px.
- A follow-up scan of 30 combinations across all three languages reproduced both failures. The tested circular workflows and deadline alerts fit. Neither scan found critical axe violations. These checks cover page width and selected headings, with a one-pixel width tolerance in the main scan. They do not establish full translation or a Lighthouse score.
- Chat speech produced decodable audio with a signal in Telugu (3.86 s) and Hindi (2.71 s). [Dashboard Listen](../src/frontend/components/bridge/Listen.tsx#L21) requested the correct locales and emitted start events. Headless Chrome listed only English voices. Regional-language pronunciation and physical speaker playback remain unverified. The dashboard lacks the chat audio fallback.
- First-run onboarding and replay are absent. The earlier request to hide Replay tour remains in effect. A replay option under settings could satisfy the brief while keeping the header compact.

## Test scope

The focused test suite passed **120 tests across 11 files**. The two local benchmark results above use the same questions. The live API comparison and the follow-up browser checks ran separately. This review covers R3–R5 only.

```powershell
npm.cmd test -- src/shared/bridge/ask.benchmark.test.ts src/backend/bridge/server.test.ts src/backend/bridge/circulars-api.test.ts src/backend/bridge/circulars.test.ts src/backend/bridge/jobs.test.ts src/backend/bridge/navigation.test.ts src/backend/auth src/shared/campus-agent/language.test.ts src/shared/speech-limits.test.ts --maxWorkers=1
node scripts/bridge-perf.mjs
node scripts/bridge-screens.mjs
```
