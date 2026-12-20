# Demo video script — CampusBridge (HWA26-EYXD)

Target **3:00** (the requirements ask for a 3-minute demo; the upload limit is 5:00 and 300 MB).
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
| **0:00–0:15** | README top → architecture diagram | "We are Tech Pros, HWA26-EYXD. This is CampusBridge, agentic workflows for BVCITS. Circulars, opportunities and a Telugu–English assistant, with roles, audit and phone support. Here is our one-page architecture." |
| **0:15–0:35** | **Staff** → Circulars → Request a circular. Type: *Guest lecture on cloud computing on 2 January at 10 AM in the CSE seminar hall.* → **Draft and send to HOD** | "R1. Staff describe the notice. AI drafts it in the college format. This one took N seconds, under the 30-second limit, and every date and number is kept." |
| **0:35–0:55** | **HOD** → Review staff requests → **Edit draft** (change one word) → **Approve** | "The HOD can edit, approve or reject. Nothing is published without this approval, and an HOD from another department cannot even see it." |
| **0:55–1:10** | **Admin** → Publish & schedule → set a time 1 minute ahead (or **Publish now**) → phone: the Telegram channel post | "The admin schedules it in IST. At that time it goes to the portal, the Telegram channel and student email." |
| **1:10–1:20** | Circulars → **History** → open the record | "R1.4. Every step is recorded with the user, role and time: request, approval, schedule, publication." |
| **1:20–1:45** | **Student** → Opportunities (ranked, fit %, reasons) → **Admin** → Opportunity matches → switch sample student to *Sai V · ECE* → **Show matches** | "R2. Opportunities come from Greenhouse, Lever, Ashby, Unstop and CodeChef. Each student gets a ranked list with reasons. A CSE web student and an ECE hardware student get different lists. Precision at five is 0.89 on 20 labelled profiles." |
| **1:45–1:55** | **Student** → Résumé → **Try a sample** → score + three improvements; → **Deadline alerts** | "Résumé feedback gives a score out of 100 and three specific improvements. Deadline reminders go out three days before." |
| **1:55–2:20** | **Student** → AI assistant. Ask *Who is the HOD of CSE?* → point at **Source**. Switch language → ask *బీటెక్ ఫీజు ఎంత?* → ask *లైబ్రరీ ఫైన్ ఎంత?* (hand-off card). Phone: same question to the Telegram bot | "R3. The assistant answers from campus documents with citations, in English and Telugu. When it is not sure, it hands over to the right office with phone and email. The same answers work on Telegram. It scores 30 out of 30 on our test questions." |
| **2:20–2:40** | **Student** opens `127.0.0.1:3011/api/bridge/access?id=x` → `403 Forbidden`. Terminal: `npm run bridge:perf` → p95 line and the **429** line. **Admin** → Audit log | "R4. Four roles. A student calling an admin API gets 403, and it is logged. After 20 requests in a minute the API returns 429. The admin audit log shows every critical action with user and time." |
| **2:40–2:52** | DevTools device bar at **360 px** → globe → **తెలుగు** → press **Listen** on an alert (let it speak 2 s) → profile menu → **Replay tour** | "R5. Every screen works in Telugu and Hindi, on a 360-pixel phone, with read-aloud and a three-step tour you can replay." |
| **2:52–3:00** | Terminal: `npm run bridge:check` (coverage summary, about 6 s) and the `npm test` summary | "NFR. 1,067 tests pass, coverage is 92 percent, answers come back in under a second, and the whole system starts with one command: npm run bridge:local. Thank you." |

## After recording

- Trim dead time. If the file is over 300 MB, compress it:
  `ffmpeg -i raw.mp4 -vcodec libx264 -crf 26 -preset medium -acodec aac -b:a 128k HWA26-EYXD_demo.mp4`
- Check the length is ≤ 5:00 (aim for about 3:00) and the audio is clear.
- Put back `CAMPUS_EMAIL_MODE` / `circular-recipients.json` if you changed them.
