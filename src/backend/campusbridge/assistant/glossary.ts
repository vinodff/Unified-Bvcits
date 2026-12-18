// Telugu / Hindi → English retrieval terms.
//
// The campus documents are indexed in English. A Telugu or Hindi question is
// mapped onto the same index through this glossary, so "కాకినాడ బస్సు ఫీజు?" and
// "Kakinada bus fee?" retrieve the same passage. Telugu is agglutinative
// (ఫీజు, ఫీజులు, ఫీజెంత), so Telugu keys match as word PREFIXES of 3+ characters.

export const TELUGU_TERMS: [string, string][] = [
  ["ఫీజ", "fee fees tuition"],
  ["ఫీ", "fee"],
  ["ట్యూషన్", "tuition fee"],
  ["హాస్టల్", "hostel"],
  ["వసతి", "hostel stay"],
  ["భోజన", "food hostel dining"],
  ["బస్", "bus transport route"],
  ["రూట్", "route bus"],
  ["రవాణా", "transport bus"],
  ["స్టాప్", "stop bus"],
  ["ప్లేస్‌మెంట", "placement placements"],
  ["ప్లేస్మెంట", "placement placements"],
  ["ప్యాకేజ", "package lpa"],
  ["లక్ష", "lpa package"],
  ["అత్యధిక", "highest"],
  ["అత్యుత్తమ", "highest"],
  ["సగటు", "average"],
  ["కంపెనీ", "recruiters company"],
  ["రిక్రూటర", "recruiters"],
  ["ఉద్యోగ", "placement job offers"],
  ["హెచ్ఓడ", "hod head"],
  ["హెచ్‌ఓడ", "hod head"],
  ["విభాగాధిపత", "hod head department"],
  ["అధిపతి", "head hod"],
  ["హెడ్", "head hod"],
  ["కౌన్సెలింగ", "counselling code eapcet"],
  ["కోడ్", "code"],
  ["అడ్మిషన", "admission admissions"],
  ["ప్రవేశ", "admission admissions"],
  ["సీట్", "seats intake"],
  ["ఫ్యాకల్ట", "faculty"],
  ["అధ్యాపక", "faculty"],
  ["ఎక్కడ", "location address located"],
  ["చిరునామా", "address location"],
  ["లొకేషన", "location"],
  ["ఫోన", "phone contact number"],
  ["నంబర", "number phone"],
  ["సంప్రదించ", "contact phone email"],
  ["ఈమెయిల", "email contact"],
  ["మెయిల", "email"],
  ["ఫలిత", "results"],
  ["రిజల్ట", "results"],
  ["మార్కుల", "marks results"],
  ["పరీక్ష", "exam examinations"],
  ["హాల్", "hall ticket"],
  ["టికెట", "ticket hall"],
  ["టైంటేబుల", "timetable"],
  ["సిలబస", "syllabus"],
  ["లైబ్రరీ", "library"],
  ["గ్రంథాలయ", "library"],
  ["స్కాలర్", "scholarship jvd reimbursement"],
  ["దీవెన", "jvd reimbursement vasathi"],
  ["రీయింబర్స", "reimbursement jvd"],
  ["మేనేజ్‌మెంట", "management quota"],
  ["మేనేజ్మెంట", "management quota"],
  ["కోటా", "quota"],
  ["లేటరల", "lateral entry ecet diploma"],
  ["డిప్లొమా", "diploma polytechnic"],
  ["పాలిటెక్నిక", "polytechnic diploma"],
  ["ఎంబీఏ", "mba"],
  ["ఎంసీఏ", "mca"],
  ["బీటెక", "btech"],
  ["బి.టెక", "btech"],
  ["సీఎస్ఈ", "cse"],
  ["ఈసీఈ", "ece"],
  ["ఈఈఈ", "eee"],
  ["మెకానికల", "mechanical mech"],
  ["సివిల", "civil"],
  ["గుర్తింప", "accreditation naac nba"],
  ["న్యాక", "naac accreditation"],
  ["అక్రెడిట", "accreditation"],
  ["క్యాంపస", "campus"],
  ["ఎకరా", "acres campus"],
  ["కాకినాడ", "kakinada"],
  ["రాజమండ్ర", "rajahmundry"],
  ["రాజమహేంద్ర", "rajahmundry"],
  ["రావులపాలెం", "ravulapalem"],
  ["కొత్తపేట", "kothapeta"],
  ["అమలాపురం", "amalapuram"],
  ["రాజోలు", "razole"],
  ["పాలకొల్లు", "palakollu"],
  ["నరసాపురం", "narasapuram"],
  ["టాపర", "toppers topper"],
  ["ఎవరికి", "who topper"],
  ["సెమిస్టర", "semester"],
  ["స్పెషలైజేషన", "specialisations specialisation"],
  ["ఎంట్రీ", "entry lateral"],
  ["సీఎస్ఈ", "cse"],
];

export const HINDI_TERMS: [string, string][] = [
  ["फीस", "fee fees tuition"],
  ["शुल्क", "fee fees"],
  ["ट्यूशन", "tuition fee"],
  ["हॉस्टल", "hostel"],
  ["छात्रावास", "hostel"],
  ["भोजन", "food hostel"],
  ["बस", "bus transport route"],
  ["मार्ग", "route bus"],
  ["रूट", "route bus"],
  ["परिवहन", "transport bus"],
  ["प्लेसमेंट", "placement placements"],
  ["पैकेज", "package lpa"],
  ["लाख", "lpa package"],
  ["सबसे", "highest"],
  ["अधिकतम", "highest"],
  ["औसत", "average"],
  ["कंपनी", "recruiters company"],
  ["एचओडी", "hod head"],
  ["विभागाध्यक्ष", "hod head department"],
  ["प्रमुख", "head hod"],
  ["काउंसलिंग", "counselling code"],
  ["कोड", "code"],
  ["प्रवेश", "admission admissions"],
  ["एडमिशन", "admission admissions"],
  ["सीट", "seats intake"],
  ["कहाँ", "location address located"],
  ["कहां", "location address located"],
  ["पता", "address location"],
  ["फोन", "phone contact number"],
  ["नंबर", "number phone"],
  ["संपर्क", "contact phone email"],
  ["परिणाम", "results"],
  ["रिजल्ट", "results"],
  ["परीक्षा", "exam examinations"],
  ["हॉल", "hall ticket"],
  ["पुस्तकालय", "library"],
  ["लाइब्रेरी", "library"],
  ["छात्रवृत्ति", "scholarship jvd reimbursement"],
  ["काकीनाडा", "kakinada"],
  ["राजमुंदरी", "rajahmundry"],
  ["अमलापुरम", "amalapuram"],
  ["सेमेस्टर", "semester"],
  ["मान्यता", "accreditation naac nba"],
];

const TELUGU = /[\u0C00-\u0C7F]/;
const DEVANAGARI = /[\u0900-\u097F]/;

export type QueryLang = "en" | "te" | "hi";

export function detectLanguage(text: string): QueryLang {
  if (TELUGU.test(text)) return "te";
  if (DEVANAGARI.test(text)) return "hi";
  return "en";
}

/** Indic words (combining marks kept — see campus-agent/normalize.ts for why \p{M} matters). */
export function indicWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}\p{M}\u200c\u200d]+/u)
    .filter(Boolean);
}

/** Question words, particles and "college" itself — they carry no retrievable meaning. */
export const INDIC_STOPWORDS = new Set(
  (
    "ఎంత ఎంతా ఏమిటి ఏంటి ఎవరు ఎలా ఎప్పుడు ఎన్ని ఏది ఏ ఈ ఆ ఉంది ఉన్నాయి ఉందా ఉన్నారు ఇస్తే కి కు లో నుంచి నుండి మరియు గురించి " +
    "చెప్పండి చెప్పు కావాలి చూడాలి చూడాలంటే చూడాలి? వచ్చింది వస్తుంది మా నా మీ కాలేజీ కాలేజ్ కళాశాల గారు అంటే అండి దయచేసి " +
    "क्या है हैं का की के में से को कौन कितना कितनी कितने कैसे कब और पर यह वह मैं मुझे बताइए बताओ चाहिए कॉलेज ही भी तो एक हो था कहाँ? कृपया"
  ).split(" "),
);

const INDIC_SCRIPT = /[\u0900-\u097F\u0C00-\u0C7F]/;

/** English terms for ONE Telugu/Hindi word, or [] when the glossary has no entry. */
export function translateWord(word: string): string[] {
  for (const [key, en] of [...TELUGU_TERMS, ...HINDI_TERMS]) {
    if (key.length >= 3 ? word.startsWith(key) : word === key) return en.split(" ");
  }
  return [];
}

/** The Telugu/Hindi content words of a question (question words and particles removed). */
export function indicContentWords(text: string): string[] {
  return indicWords(text).filter((w) => INDIC_SCRIPT.test(w) && !INDIC_STOPWORDS.has(w));
}

/** English retrieval terms implied by the Telugu/Hindi words in a question. */
export function translateTerms(text: string): string[] {
  return indicContentWords(text).flatMap(translateWord);
}
