// Labelled evaluation set for opportunity matching (R2.2: precision@5 ≥ 0.6 on 20 profiles).
//
// THIS IS SYNTHETIC TEST DATA. Organisations are named "Sample …" on purpose.
//
// How the labels work (and why they are not circular):
//   • Each opportunity carries a hidden `domain` label, assigned by a human reading
//     the posting. The matcher NEVER sees it — it only gets title, skills,
//     description, kind and eligibility.
//   • Each profile lists `targets`: the domains that student actually wants.
//   • An opportunity is RELEVANT to a profile iff its domain is in the profile's
//     targets AND the student is eligible (year / branch).
// Several postings are deliberate confounders — an "AI for Agriculture" IoT
// hackathon, a "Data Analyst Intern – Marketing team", a security internship at a
// bank — so keyword overlap alone is not enough to score well.
//
// The team should review these labels; change a label and re-run `npm run cb:eval`.

export type EvalDomain = "web" | "ml" | "data" | "cp" | "security" | "embedded" | "power" | "mech" | "civil" | "business";

export interface EvalOpportunity {
  id: string;
  domain: EvalDomain;
  kind: "internship" | "hackathon" | "competition" | "job" | "scholarship" | "workshop";
  title: string;
  organization: string;
  skills: string[];
  description: string;
  years?: number[];
  branches?: string[];
  /** Deadline as days after EVAL_TODAY. */
  days: number;
}

export interface EvalProfile {
  id: string;
  department: string;
  studyYear: number;
  skills: string[];
  interests: string[];
  targets: EvalDomain[];
}

export const EVAL_TODAY = "2026-12-19";

export const EVAL_OPPORTUNITIES: EvalOpportunity[] = [
  // --- web
  { id: "w1", domain: "web", kind: "internship", title: "Frontend Developer Intern (React)", organization: "Sample Edtech Labs", skills: ["react", "javascript", "css"], description: "Build responsive pages for a learning platform used by school students. Work with designers to turn Figma screens into reusable components.", days: 20 },
  { id: "w2", domain: "web", kind: "hackathon", title: "Build-for-Bharat Web Sprint", organization: "Sample Dev Community", skills: [], description: "48-hour sprint to ship a working website or web app for a local business: online menus, booking pages, inventory trackers.", days: 9 },
  { id: "w3", domain: "web", kind: "internship", title: "Backend Intern – Node.js & PostgreSQL", organization: "Sample Logistics Tech", skills: ["node.js", "postgresql", "rest api"], description: "Design REST endpoints and database tables for shipment tracking. Write tests and deploy on a small Linux server.", days: 25 },
  { id: "w4", domain: "web", kind: "competition", title: "Full-Stack Campus App Challenge", organization: "Sample University Tech Club", skills: ["html", "css", "javascript", "django"], description: "Teams build a full stack application (frontend, backend and database) that solves a campus problem; judged on usability and code quality.", days: 30 },
  { id: "w5", domain: "web", kind: "internship", title: "WordPress & PHP Website Intern", organization: "Sample Digital Agency", skills: ["php", "css"], description: "Maintain client websites, customise themes, fix PHP plugins and improve page speed.", days: 14 },
  { id: "w6", domain: "web", kind: "workshop", title: "Next.js Weekend Bootcamp", organization: "Sample Developer Circle", skills: ["next.js", "typescript"], description: "Hands-on bootcamp covering routing, server components and deploying a personal portfolio site.", days: 6 },
  // --- ml
  { id: "m1", domain: "ml", kind: "internship", title: "Machine Learning Intern – Crop Disease Detection", organization: "Sample AgriTech", skills: ["python", "pytorch", "computer vision"], description: "Train image classification models (CNNs) on leaf photographs and evaluate them with precision and recall.", years: [3, 4], days: 18 },
  { id: "m2", domain: "ml", kind: "hackathon", title: "GenAI Build Day", organization: "Sample AI Collective", skills: ["python", "llm"], description: "Prototype an LLM-powered assistant using open models; retrieval-augmented generation encouraged.", days: 8 },
  { id: "m3", domain: "ml", kind: "competition", title: "Telugu Speech Recognition Challenge", organization: "Sample Language Lab", skills: ["deep learning", "nlp"], description: "Improve word error rate on a Telugu speech dataset using deep learning models.", days: 35 },
  { id: "m4", domain: "ml", kind: "internship", title: "NLP Research Intern", organization: "Sample Research Foundation", skills: ["nlp", "python", "transformers"], description: "Work on text classification and named-entity recognition for Indian languages; read papers and run experiments.", years: [3, 4], branches: ["CSE", "AIML", "AIDS"], days: 22 },
  { id: "m5", domain: "ml", kind: "workshop", title: "Deep Learning Summer School", organization: "Sample Institute of AI", skills: ["tensorflow", "pytorch"], description: "Two-week programme on neural networks, optimisation and model deployment, with daily labs.", days: 40 },
  { id: "m6", domain: "ml", kind: "competition", title: "Computer Vision Traffic Analytics Challenge", organization: "Sample Smart Mobility", skills: ["opencv", "deep learning"], description: "Detect and count vehicles in CCTV footage; models are judged on accuracy and inference speed.", days: 27 },
  // --- data
  { id: "d1", domain: "data", kind: "internship", title: "Data Analyst Intern – Marketing Team", organization: "Sample Retail Co", skills: ["sql", "excel", "power bi"], description: "Clean sales data in SQL and Excel and build weekly dashboards in Power BI for the marketing team.", days: 12 },
  { id: "d2", domain: "data", kind: "competition", title: "Analytics Case Challenge – Public Health Data", organization: "Sample Policy Lab", skills: ["pandas", "statistics"], description: "Analyse open health datasets with pandas and present visual insights to a jury.", days: 21 },
  { id: "d3", domain: "data", kind: "internship", title: "Business Intelligence Intern", organization: "Sample Finance Services", skills: ["sql", "tableau"], description: "Write SQL queries, maintain Tableau dashboards and automate monthly reports.", days: 16 },
  { id: "d4", domain: "data", kind: "hackathon", title: "Open Data Hackathon – Andhra Pradesh", organization: "Sample Civic Tech", skills: ["python", "data visualization"], description: "Use government open data to build data stories and visualisations about districts.", days: 11 },
  { id: "d5", domain: "data", kind: "workshop", title: "SQL for Analysts – 3-day Workshop", organization: "Sample Data Academy", skills: ["sql"], description: "Joins, window functions and reporting queries on real datasets.", days: 5 },
  { id: "d6", domain: "data", kind: "internship", title: "Data Science Intern – Customer Churn", organization: "Sample Telecom", skills: ["python", "pandas", "scikit-learn"], description: "Explore customer data, engineer features and build a churn prediction model; communicate findings to managers.", days: 24 },
  // --- competitive programming
  { id: "c1", domain: "cp", kind: "competition", title: "Monthly Long Challenge – Algorithms", organization: "Sample Coding Platform", skills: ["c++", "algorithms"], description: "Ten-day algorithmic contest with problems on graphs, dynamic programming and number theory.", days: 10 },
  { id: "c2", domain: "cp", kind: "competition", title: "Inter-College Code Relay", organization: "Sample Coding Club", skills: [], description: "Teams solve timed data structures problems in rotation; C++, Java or Python allowed.", days: 15 },
  { id: "c3", domain: "cp", kind: "competition", title: "Beginner Coding Cup", organization: "Sample Coding Platform", skills: [], description: "Easy-to-medium problems for first and second year students new to competitive programming.", years: [1, 2], days: 7 },
  { id: "c4", domain: "cp", kind: "job", title: "Graduate Software Engineer – Coding Test Hiring", organization: "Sample IT Services", skills: ["data structures", "algorithms"], description: "Hiring through an online coding assessment on data structures and algorithms.", years: [4], branches: ["CSE", "AIML", "AIDS", "MCA", "ECE"], days: 19 },
  { id: "c5", domain: "cp", kind: "workshop", title: "DSA Bootcamp: Arrays to Graphs", organization: "Sample Mentors", skills: ["data structures", "java"], description: "Structured practice on problem-solving patterns with weekly mock contests.", days: 13 },
  { id: "c6", domain: "cp", kind: "competition", title: "ICPC-style Team Programming Practice Round", organization: "Sample Programming Society", skills: ["algorithms"], description: "Three-person teams, one computer, five hours of algorithmic problems.", days: 28 },
  // --- security
  { id: "s1", domain: "security", kind: "competition", title: "Capture The Flag – Campus Edition", organization: "Sample Security Society", skills: [], description: "Jeopardy-style CTF with web exploitation, cryptography and forensics challenges.", days: 9 },
  { id: "s2", domain: "security", kind: "internship", title: "Security Operations Intern", organization: "Sample Bank", skills: ["networking", "linux"], description: "Monitor alerts, triage phishing emails and document incidents with the SOC team.", days: 23 },
  { id: "s3", domain: "security", kind: "workshop", title: "Ethical Hacking Workshop", organization: "Sample Cyber Academy", skills: [], description: "Learn reconnaissance, vulnerability scanning and responsible disclosure in a lab environment.", days: 6 },
  { id: "s4", domain: "security", kind: "hackathon", title: "Secure Code Hackathon", organization: "Sample AppSec Group", skills: [], description: "Find and fix vulnerabilities in a deliberately insecure web application.", days: 17 },
  { id: "s5", domain: "security", kind: "internship", title: "Network Security Intern", organization: "Sample Telecom Infra", skills: ["networking", "cybersecurity"], description: "Configure firewalls and VPNs, review network logs and harden routers.", years: [3, 4], days: 26 },
  { id: "s6", domain: "security", kind: "competition", title: "Cryptography Puzzle Hunt", organization: "Sample Math Society", skills: [], description: "Break classical and modern ciphers in a week-long online puzzle hunt.", days: 12 },
  // --- embedded / electronics
  { id: "e1", domain: "embedded", kind: "competition", title: "Line-Follower Robotics Challenge", organization: "Sample Robotics Club", skills: ["arduino", "embedded c"], description: "Build an autonomous robot with IR sensors and a microcontroller to follow a track.", days: 14 },
  { id: "e2", domain: "embedded", kind: "internship", title: "Embedded Firmware Intern", organization: "Sample Consumer Electronics", skills: ["c", "embedded systems"], description: "Write firmware in C for ARM microcontrollers, debug with oscilloscopes and test boards.", branches: ["ECE", "EEE"], days: 20 },
  { id: "e3", domain: "embedded", kind: "hackathon", title: "AI for Agriculture – IoT Sensor Hackathon", organization: "Sample AgriTech", skills: [], description: "Build soil-moisture and weather IoT nodes that send data to the cloud; simple AI alerts are a bonus.", days: 10 },
  { id: "e4", domain: "embedded", kind: "internship", title: "VLSI Design Intern", organization: "Sample Semiconductor", skills: ["verilog", "fpga"], description: "RTL design in Verilog, simulation and FPGA prototyping.", years: [3, 4], branches: ["ECE"], days: 30 },
  { id: "e5", domain: "embedded", kind: "workshop", title: "PCB Design Hands-on Workshop", organization: "Sample Electronics Lab", skills: [], description: "Design, route and order a two-layer PCB for a sensor board.", days: 8 },
  { id: "e6", domain: "embedded", kind: "competition", title: "Smart Campus IoT Challenge", organization: "Sample IoT Forum", skills: ["raspberry pi"], description: "Use Raspberry Pi and sensors to automate lights, attendance or parking on campus.", days: 33 },
  // --- power / electrical
  { id: "p1", domain: "power", kind: "internship", title: "Solar Plant Operations Intern", organization: "Sample Renewable Energy", skills: [], description: "Assist with monitoring a rooftop solar plant, inverter data and maintenance schedules.", branches: ["EEE", "MECH"], days: 18 },
  { id: "p2", domain: "power", kind: "competition", title: "EV Battery Management Design Challenge", organization: "Sample Mobility Society", skills: ["matlab", "simulink"], description: "Design a battery management system concept for an electric two-wheeler, with simulation in MATLAB/Simulink.", days: 29 },
  { id: "p3", domain: "power", kind: "internship", title: "Substation Maintenance Trainee", organization: "Sample Power Distribution Company", skills: [], description: "Learn protection relays, transformers and switchgear at a 33 kV substation.", years: [3, 4], branches: ["EEE"], days: 21 },
  { id: "p4", domain: "power", kind: "hackathon", title: "Smart Grid Analytics Hackathon", organization: "Sample Energy Lab", skills: [], description: "Forecast electricity demand and detect faults on a simulated smart grid.", days: 15 },
  { id: "p5", domain: "power", kind: "workshop", title: "PLC & SCADA Training", organization: "Sample Automation Institute", skills: ["plc", "scada"], description: "Ladder logic programming and SCADA screens for industrial automation.", days: 11 },
  { id: "p6", domain: "power", kind: "competition", title: "Energy Conservation Ideas Contest", organization: "Sample State Energy Agency", skills: [], description: "Propose measures to cut electricity use in public buildings, with estimated savings.", days: 24 },
  // --- mechanical
  { id: "x1", domain: "mech", kind: "competition", title: "Go-Kart Design Championship", organization: "Sample Motorsports", skills: ["solidworks"], description: "Design, fabricate and race a go-kart; a design report and cost analysis are required.", days: 34 },
  { id: "x2", domain: "mech", kind: "internship", title: "Design Engineer Intern – CAD", organization: "Sample Auto Components", skills: ["solidworks"], description: "Create 3D models and drawings for brackets and housings.", branches: ["MECH"], days: 16 },
  { id: "x3", domain: "mech", kind: "workshop", title: "ANSYS Simulation Workshop", organization: "Sample CAE Academy", skills: ["ansys"], description: "Finite element analysis of beams and thermal analysis of heat sinks.", days: 9 },
  { id: "x4", domain: "mech", kind: "internship", title: "Manufacturing Plant Intern", organization: "Sample Tractors Ltd", skills: [], description: "Study assembly line processes, time studies and quality checks on the shop floor.", years: [3, 4], branches: ["MECH"], days: 22 },
  { id: "x5", domain: "mech", kind: "competition", title: "3D Printing Product Design Contest", organization: "Sample Makers Guild", skills: [], description: "Design a useful product, print a prototype and document the design iterations.", days: 19 },
  { id: "x6", domain: "mech", kind: "hackathon", title: "Drone Airframe Design Sprint", organization: "Sample Aero Club", skills: ["cad"], description: "Design a lightweight quadcopter frame and simulate its structural strength.", days: 12 },
  // --- civil
  { id: "v1", domain: "civil", kind: "competition", title: "Concrete Canoe Challenge", organization: "Sample Civil Society", skills: [], description: "Design a canoe made of lightweight concrete mixes; judged on mix design and racing.", days: 31 },
  { id: "v2", domain: "civil", kind: "internship", title: "Site Engineer Intern – Residential Construction", organization: "Sample Builders", skills: [], description: "Assist with site supervision, quantity estimation and quality checks.", branches: ["CIVIL"], days: 17 },
  { id: "v3", domain: "civil", kind: "workshop", title: "STAAD.Pro Structural Analysis Workshop", organization: "Sample Structures Academy", skills: ["staad pro"], description: "Model and analyse multi-storey frames in STAAD.Pro.", days: 10 },
  { id: "v4", domain: "civil", kind: "competition", title: "Smart City Transportation Planning Challenge", organization: "Sample Urban Lab", skills: [], description: "Propose traffic and public transport improvements for a mid-sized city using survey data.", days: 26 },
  { id: "v5", domain: "civil", kind: "internship", title: "Surveying & GIS Intern", organization: "Sample Infra Consultants", skills: ["gis"], description: "Total-station surveys and preparing maps in GIS for road projects.", years: [2, 3, 4], branches: ["CIVIL"], days: 20 },
  { id: "v6", domain: "civil", kind: "competition", title: "Green Building Design Contest", organization: "Sample Sustainability Council", skills: [], description: "Design an energy-efficient building with rainwater harvesting and passive cooling.", days: 36 },
  // --- business
  { id: "b1", domain: "business", kind: "competition", title: "National B-School Case Study Competition", organization: "Sample Business School", skills: [], description: "Analyse a business case and present a strategy to a jury of managers.", branches: ["MBA"], days: 14 },
  { id: "b2", domain: "business", kind: "internship", title: "Marketing Intern – Social Media", organization: "Sample FMCG", skills: [], description: "Plan social media campaigns, track engagement and prepare reports.", days: 13 },
  { id: "b3", domain: "business", kind: "internship", title: "Finance Intern – Equity Research", organization: "Sample Investment Firm", skills: ["excel"], description: "Read annual reports, build financial models in Excel and write stock notes.", days: 25 },
  { id: "b4", domain: "business", kind: "competition", title: "Startup Pitch Fest", organization: "Sample Incubator", skills: [], description: "Pitch a startup idea to investors; mentoring sessions for shortlisted teams.", days: 18 },
  { id: "b5", domain: "business", kind: "workshop", title: "Product Management Crash Course", organization: "Sample PM School", skills: [], description: "Learn user research, roadmaps and metrics from practising product managers.", days: 7 },
  { id: "b6", domain: "business", kind: "competition", title: "Corporate Quiz – Business & Brands", organization: "Sample Quiz Club", skills: [], description: "Business and brands quiz with online prelims and campus finals.", days: 11 },
];

export const EVAL_PROFILES: EvalProfile[] = [
  { id: "P01", department: "CSE", studyYear: 3, skills: ["javascript", "react", "html", "css"], interests: ["build websites and web apps", "internships"], targets: ["web"] },
  { id: "P02", department: "AIML", studyYear: 3, skills: ["python", "pytorch", "numpy"], interests: ["deep learning", "computer vision research"], targets: ["ml"] },
  { id: "P03", department: "AIDS", studyYear: 2, skills: ["python", "sql", "pandas", "excel"], interests: ["data analysis and dashboards"], targets: ["data"] },
  { id: "P04", department: "CSE", studyYear: 2, skills: ["c++", "java"], interests: ["competitive programming contests", "DSA practice"], targets: ["cp"] },
  { id: "P05", department: "CSE", studyYear: 4, skills: ["linux", "networking", "python"], interests: ["cyber security", "CTFs"], targets: ["security"] },
  { id: "P06", department: "ECE", studyYear: 3, skills: ["arduino", "embedded c", "matlab"], interests: ["robotics and IoT projects"], targets: ["embedded"] },
  { id: "P07", department: "EEE", studyYear: 3, skills: ["matlab", "simulink"], interests: ["renewable energy", "electric vehicles"], targets: ["power"] },
  { id: "P08", department: "MECH", studyYear: 3, skills: ["solidworks", "autocad"], interests: ["product design and automobiles"], targets: ["mech"] },
  { id: "P09", department: "CIVIL", studyYear: 3, skills: ["autocad", "staad pro"], interests: ["structural design and construction"], targets: ["civil"] },
  { id: "P10", department: "MBA", studyYear: 1, skills: ["excel", "communication"], interests: ["marketing and startups"], targets: ["business"] },
  { id: "P11", department: "CSE", studyYear: 1, skills: ["python", "html"], interests: ["learn web development", "beginner coding contests"], targets: ["web", "cp"] },
  { id: "P12", department: "AIML", studyYear: 4, skills: ["python", "nlp", "transformers"], interests: ["NLP and generative AI", "LLMs"], targets: ["ml"] },
  { id: "P13", department: "ECE", studyYear: 4, skills: ["verilog", "c"], interests: ["VLSI and chip design", "embedded systems"], targets: ["embedded"] },
  { id: "P14", department: "AIDS", studyYear: 3, skills: ["python", "scikit-learn", "sql"], interests: ["machine learning and analytics"], targets: ["ml", "data"] },
  { id: "P15", department: "EEE", studyYear: 2, skills: ["c", "arduino"], interests: ["IoT and electrical systems"], targets: ["embedded", "power"] },
  { id: "P16", department: "CSE", studyYear: 3, skills: ["node.js", "postgresql", "docker"], interests: ["backend development"], targets: ["web"] },
  { id: "P17", department: "MBA", studyYear: 2, skills: ["excel", "finance"], interests: ["finance and consulting case competitions"], targets: ["business"] },
  { id: "P18", department: "CSE", studyYear: 3, skills: ["linux", "python"], interests: ["ethical hacking", "network security internships"], targets: ["security"] },
  { id: "P19", department: "MECH", studyYear: 2, skills: ["ansys", "cad"], interests: ["simulation, drones and 3D printing"], targets: ["mech"] },
  { id: "P20", department: "CIVIL", studyYear: 4, skills: ["surveying", "gis"], interests: ["construction site work and smart cities"], targets: ["civil"] },
];
