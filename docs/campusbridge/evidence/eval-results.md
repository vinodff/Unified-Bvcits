# CampusBridge evaluation results

Generated 2026-12-18T15:26:19.475Z by `npm run cb:eval`.

## R2.2 Opportunity matching — precision@5

**Mean precision@5: 0.950** over 20 profiles (target ≥ 0.6).

| Profile | P@5 | Relevant available | Top 5 (id+ = relevant) |
|---|---|---|---|
| P01 | 1.0 | 6 | w1+ w5+ w4+ w2+ w3+ |
| P02 | 1.0 | 6 | m1+ m5+ m6+ m4+ m2+ |
| P03 | 1.0 | 6 | d1+ d3+ d6+ d4+ d2+ |
| P04 | 1.0 | 5 | c5+ c6+ c3+ c1+ c2+ |
| P05 | 0.8 | 6 | s2+ s5+ s1+ s3+ w3− |
| P06 | 1.0 | 6 | e1+ e2+ e6+ e3+ e5+ |
| P07 | 1.0 | 6 | p2+ p5+ p1+ p6+ p4+ |
| P08 | 1.0 | 6 | x5+ x2+ x6+ x1+ x3+ |
| P09 | 0.8 | 6 | v3+ v2+ v4+ v1+ x6− |
| P10 | 0.8 | 6 | d1− b4+ b2+ b3+ b1+ |
| P11 | 1.0 | 11 | w4+ c3+ w6+ w2+ w3+ |
| P12 | 1.0 | 6 | m4+ m1+ m3+ m2+ m5+ |
| P13 | 1.0 | 6 | e2+ e4+ e1+ e5+ e6+ |
| P14 | 1.0 | 12 | m1+ d6+ m6+ d5+ d1+ |
| P15 | 1.0 | 10 | e1+ e2+ e6+ e3+ p2+ |
| P16 | 1.0 | 6 | w3+ w4+ w6+ w5+ w1+ |
| P17 | 0.8 | 6 | b1+ b3+ d1− b6+ b4+ |
| P18 | 0.8 | 6 | s5+ s3+ s2+ s1+ w3− |
| P19 | 1.0 | 5 | x5+ x3+ x2+ x6+ x1+ |
| P20 | 1.0 | 6 | v4+ v2+ v5+ v3+ v1+ |

Labels: see `src/backend/campusbridge/opportunities/eval-data.ts` (synthetic corpus, hidden domain labels the matcher never sees).

## R3.2 Campus assistant — 30 questions (15 English, 15 Telugu)

**Accuracy: 100.0%** (30/30, target ≥ 85%). Slowest answer: 4 ms (target < 5000 ms).

| # | Lang | Question | Result | Why |
|---|---|---|---|---|
| en01 | en | What is the B.Tech fee for convenor quota? | ✅ | answer + citation ok |
| en02 | en | How much is the hostel fee? | ✅ | answer + citation ok |
| en03 | en | What is the MBA tuition fee? | ✅ | answer + citation ok |
| en04 | en | Who is the HOD of CSE? | ✅ | answer + citation ok |
| en05 | en | Who heads the ECE department? | ✅ | answer + citation ok |
| en06 | en | What is the counselling code for BVCITS? | ✅ | answer + citation ok |
| en07 | en | What was the highest placement package? | ✅ | answer + citation ok |
| en08 | en | What is the bus fee for the Kakinada route? | ✅ | answer + citation ok |
| en09 | en | Where is the college located? | ✅ | answer + citation ok |
| en10 | en | Is the college NAAC accredited? | ✅ | answer + citation ok |
| en11 | en | How many seats are there in CSE? | ✅ | answer + citation ok |
| en12 | en | What is the average placement package? | ✅ | answer + citation ok |
| en13 | en | How do I check my semester results? | ✅ | answer + citation ok |
| en14 | en | Can I get a refund of my revaluation fee? | ✅ | handed off to exams |
| en15 | en | What time does the library close on Sundays? | ✅ | handed off to library |
| te01 | te | CSE ఫీజు ఎంత? | ✅ | answer + citation ok |
| te02 | te | హాస్టల్ ఫీజు ఎంత? | ✅ | answer + citation ok |
| te03 | te | CSE HOD ఎవరు? | ✅ | answer + citation ok |
| te04 | te | కౌన్సెలింగ్ కోడ్ ఏమిటి? | ✅ | answer + citation ok |
| te05 | te | 38 లక్షల ప్యాకేజ్ ఎవరికి వచ్చింది? | ✅ | answer + citation ok |
| te06 | te | కాకినాడ నుంచి బస్సు ఫీజు ఎంత? | ✅ | answer + citation ok |
| te07 | te | కాలేజీ ఎక్కడ ఉంది? | ✅ | answer + citation ok |
| te08 | te | MBA ఫీజు ఎంత? | ✅ | answer + citation ok |
| te09 | te | ECE HOD ఎవరు? | ✅ | answer + citation ok |
| te10 | te | సగటు ప్యాకేజ్ ఎంత? | ✅ | answer + citation ok |
| te11 | te | రావులపాలెం బస్ రూట్ ఫీజు ఎంత? | ✅ | answer + citation ok |
| te12 | te | సెమిస్టర్ ఫలితాలు ఎలా చూడాలి? | ✅ | answer + citation ok |
| te13 | te | MCA ఫీజు ఎంత? | ✅ | answer + citation ok |
| te14 | te | లేటరల్ ఎంట్రీ ఫీజు ఎంత? | ✅ | answer + citation ok |
| te15 | te | లైబ్రరీ పుస్తకం ఆలస్యంగా ఇస్తే ఫైన్ ఎంత? | ✅ | handed off to library |
