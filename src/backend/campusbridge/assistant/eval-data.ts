// 30 test questions for the campus assistant (R3.2: ≥ 85% correct).
// 15 English + 15 Telugu. Each is graded automatically:
//   • answerable: the answer must contain one of `expect` AND cite the `doc`
//   • unanswerable (not in any campus document): it must hand over to `handoff`
// Run: npm run cb:eval

import type { OfficeId } from "./offices";

export interface AssistantEvalCase {
  id: string;
  lang: "en" | "te";
  question: string;
  expect?: string[];
  doc?: string;
  handoff?: OfficeId;
}

export const ASSISTANT_EVAL: AssistantEvalCase[] = [
  // ---- English
  { id: "en01", lang: "en", question: "What is the B.Tech fee for convenor quota?", expect: ["43,000"], doc: "fees" },
  { id: "en02", lang: "en", question: "How much is the hostel fee?", expect: ["55,000"], doc: "fees" },
  { id: "en03", lang: "en", question: "What is the MBA tuition fee?", expect: ["35,000"], doc: "fees" },
  { id: "en04", lang: "en", question: "Who is the HOD of CSE?", expect: ["Katikireddy Srinivas"], doc: "https://bvcits.edu.in/departments/computer-science-engineering/cse-hod/" },
  { id: "en05", lang: "en", question: "Who heads the ECE department?", expect: ["Siva Sankara Phani"], doc: "https://bvcits.edu.in/wp-content/uploads/2024/10/STLD-ECE-II-I-BR23-SYLLABUS.pdf#page=2" },
  { id: "en06", lang: "en", question: "What is the counselling code for BVCITS?", expect: ["BVTS"], doc: "about" },
  { id: "en07", lang: "en", question: "What was the highest placement package?", expect: ["38 LPA"], doc: "placements" },
  { id: "en08", lang: "en", question: "What is the bus fee for the Kakinada route?", expect: ["22,000"], doc: "transport" },
  { id: "en09", lang: "en", question: "Where is the college located?", expect: ["Amalapuram"], doc: "about" },
  { id: "en10", lang: "en", question: "Is the college NAAC accredited?", expect: ["NAAC"], doc: "about" },
  { id: "en11", lang: "en", question: "How many seats are there in CSE?", expect: ["180"], doc: "hods" },
  { id: "en12", lang: "en", question: "What is the average placement package?", expect: ["4 LPA"], doc: "placements" },
  { id: "en13", lang: "en", question: "How do I check my semester results?", expect: ["Autonomous Results"], doc: "https://bvcits.edu.in/examinations/autonomous/results/" },
  { id: "en14", lang: "en", question: "Can I get a refund of my revaluation fee?", handoff: "exams" },
  { id: "en15", lang: "en", question: "What time does the library close on Sundays?", expect: ["12:30 PM"], doc: "https://bvcits.edu.in/library/library-timings/" },
  // ---- Telugu
  { id: "te01", lang: "te", question: "CSE ఫీజు ఎంత?", expect: ["43,000"], doc: "fees" },
  { id: "te02", lang: "te", question: "హాస్టల్ ఫీజు ఎంత?", expect: ["55,000"], doc: "fees" },
  { id: "te03", lang: "te", question: "CSE HOD ఎవరు?", expect: ["కటికిరెడ్డి శ్రీనివాస్"], doc: "https://bvcits.edu.in/departments/computer-science-engineering/cse-hod/" },
  { id: "te04", lang: "te", question: "కౌన్సెలింగ్ కోడ్ ఏమిటి?", expect: ["BVTS"], doc: "about" },
  { id: "te05", lang: "te", question: "38 లక్షల ప్యాకేజ్ ఎవరికి వచ్చింది?", expect: ["Naga Satya Rajesh"], doc: "placements" },
  { id: "te06", lang: "te", question: "కాకినాడ నుంచి బస్సు ఫీజు ఎంత?", expect: ["22,000"], doc: "transport" },
  { id: "te07", lang: "te", question: "కాలేజీ ఎక్కడ ఉంది?", expect: ["అమలాపురం", "Amalapuram"], doc: "about" },
  { id: "te08", lang: "te", question: "MBA ఫీజు ఎంత?", expect: ["35,000"], doc: "fees" },
  { id: "te09", lang: "te", question: "ECE HOD ఎవరు?", expect: ["శివ శంకర ఫణి"], doc: "https://bvcits.edu.in/wp-content/uploads/2024/10/STLD-ECE-II-I-BR23-SYLLABUS.pdf#page=2" },
  { id: "te10", lang: "te", question: "సగటు ప్యాకేజ్ ఎంత?", expect: ["4 LPA"], doc: "placements" },
  { id: "te11", lang: "te", question: "రావులపాలెం బస్ రూట్ ఫీజు ఎంత?", expect: ["16,000"], doc: "transport" },
  { id: "te12", lang: "te", question: "సెమిస్టర్ ఫలితాలు ఎలా చూడాలి?", expect: ["Autonomous Results"], doc: "https://bvcits.edu.in/examinations/autonomous/results/" },
  { id: "te13", lang: "te", question: "MCA ఫీజు ఎంత?", expect: ["45,000"], doc: "fees" },
  { id: "te14", lang: "te", question: "లేటరల్ ఎంట్రీ ఫీజు ఎంత?", expect: ["43,000"], doc: "fees" },
  { id: "te15", lang: "te", question: "లైబ్రరీ పుస్తకం ఆలస్యంగా ఇస్తే ఫైన్ ఎంత?", handoff: "library" },
];
