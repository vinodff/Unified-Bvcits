import type { Agent, Lang } from "@/shared/bridge/catalog";

type Labels = Record<Lang, string>;
const t = (en: string, te: string, hi: string): Labels => ({ en, te, hi });

export const names = {
  circulars: t("Circulars Agent", "సర్క్యులర్ ఏజెంట్", "परिपत्र एजेंट"),
  opportunities: t("Opportunity Scout", "అవకాశాల అన్వేషణ", "अवसर खोज"),
  assistant: t("Campus Assistant", "క్యాంపస్ సహాయకుడు", "कैंपस सहायक"),
  resume: t("Resume Coach", "రెజ్యూమే కోచ్", "रिज़्यूमे कोच"),
  exams: t("Placement Prep", "ప్లేస్‌మెంట్ సాధన", "प्लेसमेंट अभ्यास"),
  marketing: t("Campaign Planner", "ప్రచార ప్రణాళిక", "प्रचार योजना"),
  blog: t("Blog Writer", "బ్లాగ్ రచయిత", "ब्लॉग लेखक"),
} satisfies Record<Agent, Labels>;

export const descriptions = {
  circulars: t("Draft a notice, get HOD approval and schedule it for your campus.", "నోటీసు రాసి, హెచ్‌ఓడీ ఆమోదంతో ప్రచురణ సమయం నిర్ణయించండి.", "सूचना तैयार करें, विभागाध्यक्ष की मंज़ूरी लें और प्रकाशन का समय तय करें।"),
  opportunities: t("Match internships and hackathons to your skills and track deadlines.", "మీ నైపుణ్యాలకు సరిపోయే ఇంటర్న్‌షిప్‌లు, హ్యాకథాన్‌లు, గడువులు చూడండి.", "अपने कौशल के अनुसार इंटर्नशिप और हैकथॉन खोजें और अंतिम तारीख याद रखें।"),
  assistant: t("Ask about fees, buses or admissions in English and Telugu.", "ఫీజులు, బస్సులు, అడ్మిషన్ల గురించి తెలుగు లేదా ఆంగ్లంలో అడగండి.", "फ़ीस, बस या प्रवेश के बारे में अंग्रेज़ी या तेलुगु में पूछें।"),
  resume: t("Score your resume against a job description and get three specific fixes.", "ఉద్యోగ వివరణతో రెజ్యూమే స్కోరు, మూడు మెరుగుదలలు పొందండి.", "नौकरी के अनुसार रिज़्यूमे का स्कोर और तीन सुधार पाएं।"),
  exams: t("Practice company-specific placement questions and see the reasoning.", "కంపెనీ వారీగా ప్రశ్నలు సాధన చేసి వివరణ చూడండి.", "कंपनी के अनुसार अभ्यास प्रश्न हल करें और उत्तर समझें।"),
  marketing: t("Turn an event idea into a campaign brief and spot missing details.", "ఈవెంట్ కోసం ప్రచార ప్రణాళిక, కావాల్సిన వివరాలు చూడండి.", "कार्यक्रम के लिए प्रचार योजना बनाएं और छूटी हुई जानकारी पहचानें।"),
  blog: t("Plan a campus story with section headings and writing prompts.", "శీర్షికలు, సూచనలతో క్యాంపస్ కథనం సిద్ధం చేయండి.", "शीर्षकों और लेखन संकेतों के साथ कैंपस लेख की रूपरेखा बनाएं।"),
} satisfies Record<Agent, Labels>;

export const prompts = {
  circulars: t("Notice details", "నోటీసు వివరాలు", "सूचना विवरण"),
  opportunities: t("Skills, separated by commas", "నైపుణ్యాలు, కామాలతో వేరు చేయండి", "कौशल, अल्पविराम से अलग करें"),
  assistant: t("Starting question in English or Telugu", "తెలుగు లేదా ఆంగ్లంలో మొదటి ప్రశ్న", "अंग्रेज़ी या तेलुगु में पहला प्रश्न"),
  resume: t("Target job description", "ఉద్యోగ వివరణ", "नौकरी का विवरण"),
  exams: t("Company for practice", "సాధన కోసం కంపెనీ", "अभ्यास की कंपनी"),
  marketing: t("Campaign idea", "ప్రచార ఆలోచన", "प्रचार का विचार"),
  blog: t("Article topic", "కథనం అంశం", "लेख का विषय"),
} satisfies Record<Agent, Labels>;

export const ui = {
  agents: t("Agents", "ఏజెంట్లు", "एजेंट"),
  how: t("How it works", "ఎలా పనిచేస్తుంది", "कैसे काम करता है"),
  why: t("Why CampusBridge", "CampusBridge ఎందుకు", "CampusBridge क्यों"),
  dashboard: t("Dashboard", "డ్యాష్‌బోర్డ్", "डैशबोर्ड"),
  open: t("Open dashboard", "డ్యాష్‌బోర్డ్ తెరవండి", "डैशबोर्ड खोलें"),
  lang: t("Language", "భాష", "भाषा"),
  tagline: t("Built for higher education", "ఉన్నత విద్య కోసం", "उच्च शिक्षा के लिए"),
  line1: t("One campus.", "ఒకే క్యాంపస్.", "एक कैंपस।"),
  line2: t("Seven", "ఏడు", "सात"),
  focus: t("AI agents.", "AI ఏజెంట్లు.", "AI एजेंट।"),
  intro: t("From approving circulars to finding internships, CampusBridge brings everyday campus work into one dashboard.", "సర్క్యులర్ల ఆమోదం నుంచి ఇంటర్న్‌షిప్‌ల వరకు, క్యాంపస్ పనులన్నీ ఒకే డ్యాష్‌బోర్డ్‌లో.", "परिपत्र की मंज़ूरी से इंटर्नशिप की खोज तक, कैंपस के रोज़मर्रा के काम एक ही डैशबोर्ड पर।"),
  explore: t("Explore agents", "ఏజెంట్లను చూడండి", "एजेंट देखें"),
  demo: t("Try live demo", "డెమో ప్రయత్నించండి", "डेमो आज़माएं"),
  meet: t("Meet your agents", "మీ ఏజెంట్లు", "अपने एजेंट से मिलें"),
  tour: t("Quick tour", "పరిచయం", "परिचय"),
  help: t("First time here?", "ఇది మీ మొదటిసారా?", "पहली बार आए हैं?"),
  title: t("Agent dashboard", "ఏజెంట్ డ్యాష్‌బోర్డ్", "एजेंट डैशबोर्ड"),
  sub: t("Try a campus workflow or build your own from a template.", "క్యాంపస్ పనిని ఎంచుకోండి లేదా మీ ఏజెంట్‌ను రూపొందించండి.", "कैंपस का काम चुनें या टेम्पलेट से अपना एजेंट बनाएं।"),
  custom: t("My agents", "నా ఏజెంట్లు", "मेरे एजेंट"),
  builtIn: t("Campus agents", "క్యాంపస్ ఏజెంట్లు", "कैंपस एजेंट"),
  build: t("Build an agent", "ఏజెంట్ తయారు చేయండి", "एजेंट बनाएं"),
  template: t("Workflow template", "వర్క్‌ఫ్లో నమూనా", "वर्कफ़्लो टेम्पलेट"),
  question: t("How do I apply for admission?", "అడ్మిషన్ ఎలా పొందాలి?", "How do I apply for admission?"),
  details: t("Robotics club meets every Friday at 4 pm in Lab 2.", "రోబోటిక్స్ క్లబ్ ప్రతి శుక్రవారం సాయంత్రం 4 గంటలకు ల్యాబ్ 2లో కలుస్తుంది.", "रोबोटिक्स क्लब की बैठक हर शुक्रवार शाम 4 बजे लैब 2 में होगी।"),
  example: t("Use example", "నమూనా వాడండి", "उदाहरण भरें"),
  alias: t("e.g. Placement helper", "ఉదా. ప్లేస్‌మెంట్ సహాయకుడు", "जैसे प्लेसमेंट सहायक"),
  name: t("Agent name", "ఏజెంట్ పేరు", "एजेंट का नाम"),
  save: t("Save agent", "ఏజెంట్‌ను సేవ్ చేయండి", "एजेंट सहेजें"),
  note: t("Saved in this browser. Use sample details and leave out personal information.", "ఈ బ్రౌజర్‌లో సేవ్ అవుతుంది. వ్యక్తిగత వివరాలు కాకుండా నమూనా వివరాలు ఇవ్వండి.", "इसी ब्राउज़र में सहेजा जाएगा। व्यक्तिगत जानकारी की जगह उदाहरण दें।"),
  remove: t("Delete agent", "ఏజెంట్ తొలగించండి", "एजेंट हटाएं"),
  confirm: t("Delete this saved agent?", "ఈ ఏజెంట్‌ను తొలగించాలా?", "सहेजा हुआ एजेंट हटाएं?"),
  edit: t("Edit agent", "ఏజెంట్ సవరించండి", "एजेंट संपादित करें"),
  cancel: t("Cancel", "రద్దు", "रद्द करें"),
  close: t("Close", "మూసివేయి", "बंद करें"),
  denied: t("Your account doesn’t have access to that service.", "ఆ సేవకు మీ ఖాతాకు అనుమతి లేదు.", "आपके खाते को इस सेवा की अनुमति नहीं है।"),
  error: t("Unable to save agents in this browser. Check site storage permissions.", "ఏజెంట్‌ను సేవ్ చేయలేకపోయాం. బ్రౌజర్ అనుమతులు చూడండి.", "एजेंट सहेजा नहीं जा सका। ब्राउज़र की स्टोरेज अनुमति जांचें।"),
  duplicate: t("Choose a different name for this agent.", "మరో పేరు ఎంచుకోండి.", "दूसरा नाम चुनें।"),
  services: t("Campus services", "క్యాంపస్ సేవలు", "कैंपस सेवाएं"),
  login: t("Sign in", "లాగిన్", "साइन इन"),
  full: t("Open campus workspace", "క్యాంపస్ సేవ తెరవండి", "कैंपस कार्यक्षेत्र खोलें"),
  campus: t("BVCITS portal", "BVCITS పోర్టల్", "BVCITS पोर्टल"),
  home: t("Home", "హోమ్", "होम"),
  howTitle: t("From request to approved circular", "అభ్యర్థన నుంచి ఆమోదం వరకు", "अनुरोध से मंज़ूरी तक"),
  start: t("Try the circular workflow", "సర్క్యులర్ ప్రయత్నించండి", "परिपत्र आज़माएं"),
  whyTitle: t("Less chasing. More time for students.", "విద్యార్థుల కోసం మరింత సమయం.", "विद्यार्थियों के लिए अधिक समय।"),
};

export const steps = [
  [t("Describe the notice", "నోటీసు వివరాలు ఇవ్వండి", "सूचना का विवरण दें"), t("Staff enter the subject and key dates. The agent formats them into a campus circular.", "విషయం, తేదీలు ఇస్తే ఏజెంట్ సర్క్యులర్ సిద్ధం చేస్తుంది.", "कर्मचारी विषय और तारीखें देते हैं। एजेंट परिपत्र तैयार करता है।")],
  [t("Review as HOD", "హెచ్‌ఓడీ సమీక్ష", "विभागाध्यक्ष की समीक्षा"), t("The department head can edit, reject or approve. Every decision stays in the history.", "విభాగాధిపతి సవరించవచ్చు, తిరస్కరించవచ్చు లేదా ఆమోదించవచ్చు. చరిత్రలో ప్రతి నిర్ణయం ఉంటుంది.", "विभागाध्यक्ष संपादित, अस्वीकार या स्वीकृत कर सकते हैं। हर निर्णय दर्ज होता है।")],
  [t("Schedule delivery", "సమయం ఎంచుకోండి", "समय तय करें"), t("Pick a release time and check the demo portal and simulated Telegram outbox.", "సమయం ఎంచుకుని డెమో పోర్టల్, నమూనా టెలిగ్రామ్ అవుట్‌బాక్స్ చూడండి.", "समय चुनें और डेमो पोर्टल व सिम्युलेटेड टेलीग्राम आउटबॉक्स जांचें।")],
];
export const benefits = [
  [t("Students", "విద్యార్థులు", "विद्यार्थी"), t("Find a role that fits your skills, improve your resume for it and practice the company’s test.", "నైపుణ్యాలకు సరిపోయే ఉద్యోగం చూసి, రెజ్యూమే మెరుగుపరచి, పరీక్షకు సిద్ధం అవ్వండి.", "कौशल के अनुसार अवसर खोजें, रिज़्यूमे सुधारें और कंपनी की परीक्षा का अभ्यास करें।")],
  [t("Faculty", "అధ్యాపకులు", "शिक्षक"), t("Answer recurring questions in Telugu and English with links to the relevant campus pages.", "కాలేజీ పేజీల లింకులతో తెలుగు, ఆంగ్లంలో ప్రశ్నలకు జవాబులు ఇవ్వండి.", "बार-बार पूछे गए सवालों के जवाब तेलुगु और अंग्रेज़ी में कैंपस पेजों के लिंक के साथ दें।")],
  [t("Campus teams", "క్యాంపస్ బృందాలు", "कैंपस टीमें"), t("See who approved a notice and when. Turn the same event details into a campaign brief or a blog outline.", "నోటీసు ఎవరు ఎప్పుడు ఆమోదించారో చూడండి. ఈవెంట్ వివరాలతో ప్రచార ప్రణాళిక లేదా బ్లాగ్ సిద్ధం చేయండి.", "जानें किसने कब मंज़ूरी दी। उन्हीं विवरणों से प्रचार योजना या ब्लॉग की रूपरेखा बनाएं।")],
];
