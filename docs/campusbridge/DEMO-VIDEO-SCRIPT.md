# Demo video script — CampusBridge (HWA26-EYXD)

Target **about 3:10**: R1–R5 and NFR in the first 2:40, then 25 seconds on the extra agents. The requirements ask for a 3-minute demo and the upload limit is 5:00 and 300 MB. To stay at exactly 3:00, shorten the extras segment to 15 seconds.
File name for upload: **`HWA26-EYXD_demo.mp4`**.

The AI evaluator turns your voice into text, so **say the requirement number and the result out loud** ("R2: precision at five is 0.89"). Show the real app, not slides. Keep every claim in the video identical to the README.

## Before you press record (10 minutes)

1. **Stop real deliveries.** The demo stack now has Telegram and email set to `live`. A live department publication also emails every address in `.data/local-supabase/circular-recipients.json`, even with the redirect on. For the recording:
   - in `.data/local-supabase/app.env` set `CAMPUS_EMAIL_MODE=sandbox` (keep Telegram `live` only if the channel is your own test channel), **or**
   - rename `circular-recipients.json` to `circular-recipients.off.json` until you finish.
   Restart the worker after changing `app.env`.
2. Start the app: `npm run bridge:local` (or `start-campusbridge.cmd`). Wait for http://127.0.0.1:3011/login.
3. Open four browser profiles or windows, signed in as **staff**, **HOD**, **admin** and **student** (demo buttons on `/login`). Close the tour in each, except one for the R5 replay.
4. Open one terminal in the project folder. Run `npm test` once now, off camera, so its summary (`80 passed · 1067 passed`) is on screen to show later.
5. Phone for Telegram: open the bot chat and the department channel.
6. Recorder: Windows 11 **Snipping Tool → Record** (`Win + Shift + R`) with the microphone on, or OBS at 1920×1080, 30 fps. Close notifications.

## Shot list and narration

| Time | Screen | Say (short, clear) |
|---|---|---|
| **0:00–0:12** | README top → architecture diagram | "We are Tech Pros, HWA26-EYXD. This is CampusBridge, agentic campus workflows for BVCITS. Here is our one-page architecture." |
| **0:12–0:30** | **Staff** → Circulars → Request a circular. Type: *Guest lecture on cloud computing on 2 January at 10 AM in the CSE seminar hall.* → **Draft and send to HOD** | "R1. Staff describe the notice. AI drafts it in the college format in N seconds, under the 30-second limit, keeping every date and number." |
| **0:30–0:46** | **HOD** → Review staff requests → **Edit draft** (change one word) → **Approve** | "The HOD can edit, approve or reject. Nothing is published without approval, and another department cannot even see it." |
| **0:46–1:00** | **Admin** → Publish & schedule → a time 1 minute ahead (or **Publish now**) → phone: the Telegram channel post | "The admin schedules it in IST. At that time it goes to the portal, the Telegram channel and student email." |
| **1:00–1:08** | Circulars → **History** → open the record | "Every step is recorded with user, role and time." |
| **1:08–1:30** | **Student** → Opportunities → **Admin** → Opportunity matches → switch to *Sai V · ECE* → **Show matches** | "R2. Opportunities come from five public feeds. Each student gets a ranked list with reasons. A CSE student and an ECE student get different lists. Precision at five is 0.89 on 20 labelled profiles." |
| **1:30–1:40** | **Student** → Résumé → **Try a sample** → **Deadline alerts** | "Résumé feedback gives a score out of 100 and three specific improvements. Reminders go out three days before the deadline." |
| **1:40–2:02** | **Student** → AI assistant: *Who is the HOD of CSE?* → **Source**. Switch language → *బీటెక్ ఫీజు ఎంత?* → *లైబ్రరీ ఫైన్ ఎంత?* (hand-off). Phone: same question to the Telegram bot | "R3. Answers come from campus documents with citations, in English and Telugu. When unsure, it hands over to the right office with phone and email. Same answers on Telegram. 30 out of 30 on our test questions." |
| **2:02–2:20** | **Student** opens `127.0.0.1:3011/api/bridge/access?id=x` → 403. Terminal: `npm run bridge:perf` → p95 and **429** lines. **Admin** → Audit log | "R4. A student calling an admin API gets 403, and it is logged. After 20 requests a minute the API returns 429. The audit log shows every critical action with user and time." |
| **2:20–2:32** | DevTools at **360 px** → **తెలుగు** → **Listen** (2 s of audio) → **Replay tour** | "R5. Telugu and Hindi on every screen, on a 360-pixel phone, with read-aloud and a replayable tour." |
| **2:32–2:40** | Terminal: `npm run bridge:check` summary and the `npm test` summary | "NFR. 1,067 tests pass, coverage is 92 percent, answers return in under a second, and one command starts everything." |
| **2:40–2:48** | **Admin** → Careers → **Opportunities Agent** console (66 live, the latest run) | "Beyond Phase 2: our Opportunities Agent checks five public sources every morning, removes scams and closed links, and keeps 66 verified opportunities ready for students." |
| **2:48–2:58** | **Admin** → Placement portal → Admin Console (type *Infosys* in the box, **do not press the buttons**) → **Student** → Exam Dashboard → **Start mock interview** on an existing exam | "The Placement Cell Agent turns a company name into a practice exam and a mock interview, and emails both to students. The interview is Rehearse, our own AI interview app." |
| **2:58–3:06** | **Admin** → Marketing Studio → the generated posts image (`screenshots/V2-marketing-generated-posts-sandbox.png`) or a **Brand template** preview | "The Marketing Studio makes branded posts for Instagram, Facebook and LinkedIn, approved by an admin. That is work a college usually pays an agency for." |
| **3:06–3:10** | README top | "All code, tests and evidence are in our repository, tagged phase2-final. Thank you." |

**Safety during the extras:** do not press **Prepare and email both** unless email is in sandbox, because it emails students. In the Marketing Studio, **ChatGPT design** makes a paid OpenAI call, so use **Brand template** or the saved sandbox image instead.

## After recording

- Trim dead time. If the file is over 300 MB, compress it:
  `ffmpeg -i raw.mp4 -vcodec libx264 -crf 26 -preset medium -acodec aac -b:a 128k HWA26-EYXD_demo.mp4`
- Check the length is ≤ 5:00 (aim for about 3:10) and the audio is clear.
- Put back `CAMPUS_EMAIL_MODE` / `circular-recipients.json` if you changed them.
