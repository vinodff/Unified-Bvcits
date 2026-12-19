import { BUS_ROUTES } from "@/shared/data/bvcits-bot-knowledge";
import { places, type Place } from "@/frontend/campus-map/campus";
import { normalize, scoreAlias, tokenize } from "./normalize";
import type { AgentReply, ConversationContext, NavigationTarget } from "./types";

// Unlike map search, chat must not redirect for a partial match such as "CS" in "physics".
const aliases: Record<string, string[]> = {
  cse: ["cse", "csc", "c s e", "c s c", "cs block", "computer science", "సీఎస్ఈ", "సిఎస్ఈ", "సీఎస్సీ", "సిఎస్సి", "సి ఎస్ ఈ", "సీ ఎస్ ఈ", "కంప్యూటర్ సైన్స్", "सीएसई", "सीएससी", "सी एस ई", "कंप्यूटर साइंस"],
  admin: ["admin", "administration", "administrative block", "main building", "reception", "మెయిన్ బ్లాక్", "అడ్మిన్", "मुख्य भवन", "मेन ब्लॉक"],
  cafe: ["canteen", "cafe", "food court", "క్యాంటీన్", "కాంటీన్", "కేఫ్", "कैंटीन", "कैफेटेरिया"],
  grounds: ["sports field", "playground", "cricket ground", "ground", "గ్రౌండ్", "మైదానం", "मैदान", "ग्राउंड"],
  statue: ["statue", "విగ్రహం", "స్టాచ్యూ", "मूर्ति", "प्रतिमा"],
  parking: ["parking", "bike stand", "పార్కింగ్", "पार्किंग"],
  gate: ["gate", "main entrance", "గేట్", "గేటు", "गेट", "मुख्य द्वार"],
  bus: ["bus stop", "bus stand", "బస్ స్టాప్", "బస్ పార్కింగ్", "బస్సు పార్కింగ్", "बस स्टॉप", "बस पार्किंग"],
  north: ["north wing", "నార్త్ బ్లాక్", "नॉर्थ ब्लॉक"],
  south: ["south wing", "సౌత్ బ్లాక్", "साउथ ब्लॉक"],
};

function mentions(words: string[], phrases: string[]) {
  return phrases.some(phrase => scoreAlias(words, phrase) > 0);
}

function landmarks(words: string[]): Place[] {
  const matches = places.filter(place => mentions(words, [place.name.toLowerCase(), ...(aliases[place.id] ?? [])]));
  // “Bus Parking” contains the less specific “parking”.
  return matches.some(p => p.id === "bus") ? matches.filter(p => p.id !== "parking") : matches;
}

const directions = [
  "where", "locate", "located", "direction", "directions", "route", "walk to", "reach", "take me", "get to", "navigate", "way to",
  "location", "map", "show me", "find", "go to", "ekkada", "ekada", "dari", "ela vellali",
  "ఎక్కడ", "ఎలా వెళ్ళాలి", "ఎలా వెళ్లాలి", "దారి", "మ్యాప్", "రూట్", "చూపించ",
  "कहाँ", "कहां", "रास्ता", "कैसे जाऊं", "कैसे पहुँचूँ", "नक्शा", "मैप", "kahan", "kaha", "rasta",
];
const otherTopics = [
  "syllabus", "fees", "fee", "fare", "tuition", "seats", "cutoff", "intake", "courses", "admission", "admissions",
  "faculty", "phone", "number", "contact", "email", "results", "placements", "placement", "timetable", "schedule",
  "website", "page", "link", "scholarship", "apply", "registration", "cost", "price", "hours", "timings", "bus routes",
  "information", "info", "details", "quota", "program", "programme", "curriculum", "calendar", "package", "login", "portal",
  "ఫీజు", "సిలబస్", "సీట్లు", "నంబర్", "ఫోన్", "ఫలితాలు", "అధ్యాపక", "फीस", "फ़ीस", "शुल्क", "पाठ्यक्रम", "सिलेबस",
];
const unmapped = [
  "floor", "lab", "labs", "laboratory", "room", "classroom", "hod", "chamber", "hall", "toilet", "washroom",
  "library", "hostel", "auditorium", "ece", "eee", "civil", "mechanical", "aiml", "ai ml", "ai and ml", "mba", "mca",
  "గది", "ల్యాబ్", "లైబ్రరీ", "హాస్టల్", "कमरा", "कक्ष", "लैब", "पुस्तकालय", "छात्रावास",
];

// A named town's bus stand is part of the college transport service, not Bus Parking.
const externalStops = BUS_ROUTES.flatMap(route => route.stops)
  .map(stop => normalize(stop).replace(/ (?:rtc|clock tower|bus stand|centre|junction|kotipalli).*$/, ""))
  .filter(stop => !stop.endsWith("campus"))
  .concat(["కాకినాడ", "అమలాపురం", "రాజమండ్రి", "రావులపాలెం", "రాజోలు", "పాలకొల్లు", "काकीनाडा", "अमलापुरम", "राजमुंदरी"]);

// Permit GPS for ordinary request wording before “to”. Extra words may be a named
// origin, so resolve them as such even if they aren't in the campus catalogue.
const requestWords = new Set([
  "please", "can", "could", "would", "you", "me", "i", "my", "how", "do", "should", "want", "need", "like",
  "show", "give", "tell", "find", "get", "take", "guide", "navigate", "go", "walk", "walking", "way",
  "the", "a", "to", "shortest", "best", "quickest", "fastest", "direction", "directions", "route", "map",
  "3d", "campus", "on", "from", "here", "current", "location", "gps",
]);

interface Destination {
  to?: Place;
  from?: Place;
  unavailable?: boolean;
}

// Interpret named endpoints before using GPS. Never replace an unknown named start with
// the device position, or infer an indoor destination from its building's name.
function destination(raw: string): Destination | undefined {
  if (!raw || raw.length > 400) return;
  // Speech recognition often appends a Telugu suffix to a Latin department code.
  const words = tokenize(raw.replace(/[\u200c\u200d]/g, "").replace(/([a-z])([ఀ-౿])/gi, "$1 $2"));
  const asksDirections = mentions(words, directions);
  const from = words.indexOf("from");
  const to = words.lastIndexOf("to");
  const since = words.findIndex(w => ["nunchi", "nundi", "నుంచి", "నుండి", "से"].includes(w));
  if (!asksDirections && from < 0 && to < 0 && since < 0) return;
  if (mentions(words, otherTopics)) return;
  const busQuery = mentions(words, ["bus", "buses", "transport", "బస్", "బస్సు", "बस"]);
  if (busQuery && mentions(words, externalStops)) return;

  let start: string[] = [];
  let end = words;
  if (since > 0) {
    start = words.slice(0, since);
    end = words.slice(since + 1);
  } else if (from >= 0) {
    if (to > from) {
      start = words.slice(from + 1, to);
      end = words.slice(to + 1);
    } else {
      start = words.slice(from + 1);
      end = words.slice(0, from);
    }
  } else if (to > 0) {
    const prefix = words.slice(0, to);
    if (!prefix.every(word => requestWords.has(word))) start = prefix;
    end = words.slice(to + 1);
  }

  const origins = landmarks(start);
  const targets = landmarks(end);
  const gps = mentions(start, ["here", "my location", "our location", "current location", "where i am", "my position", "current position", "gps", "ఇక్కడ", "यहाँ", "यहां"]);
  const namedRoute = (origins.length || gps) && targets.length;
  if (!asksDirections && !namedRoute && !(from >= 0 && to > from)) return;
  if (mentions(words, unmapped)) return { unavailable: true };
  const knownStart = !start.length || origins.length === 1 || (!origins.length && gps);
  if (targets.length === 1 && knownStart && origins[0] !== targets[0]) {
    return { to: targets[0], from: origins[0] };
  }
  if (targets.length || origins.length) return { unavailable: true };
  if (!busQuery && !mentions(words, ["college", "bvcits"]) &&
      (gps || (from >= 0 && to > from) || mentions(words, ["directions", "route to", "navigate to", "walk to", "way to"]))) {
    return { unavailable: true };
  }
  if (mentions(words, ["campus map", "college map", "3d map", "3d campus", "map of campus", "open map", "show map", "the map",
    "క్యాంపస్ మ్యాప్", "కాలేజ్ మ్యాప్", "कैंपस मैप", "कॉलेज का नक्शा"]) || words.join(" ") === "map") return {};
}

export interface CampusMapAnswer extends AgentReply {
  /** null means there is no unambiguous outdoor route, so leave the assistant open. */
  mapHref: string | null;
  context: ConversationContext;
  replyHindi: string;
  spokenHindi: string;
}

/** A small deterministic reply shared by text, speech, the offline engine and the API.
 * Only IDs in the campus model enter links. No coordinates or model output are used. */
export function campusMapAnswer(raw: string, previous: ConversationContext): CampusMapAnswer | undefined {
  const route = destination(raw);
  if (!route) return;
  const { to, from, unavailable } = route;
  const href = to ? `/campus-map?to=${to.id}&from=${from?.id ?? "gps"}` : "/campus-map";
  const label = from ? `${from.name} → ${to?.name}` : to?.name;
  const en = unavailable
    ? "I couldn’t match a single outdoor route. Try a mapped landmark such as Main Gate or CSE Block. For rooms and floors, check campus signs."
    : label ? `${label}. The walking route is approximate. Check signs on campus.`
    : "Explore the 3D campus map. Select a landmark for walking directions.";
  const te = unavailable
    ? "మార్గాన్ని గుర్తించలేకపోయాను. మెయిన్ గేట్ లేదా CSE బ్లాక్ వంటి ప్రదేశం అడగండి. గదులు, అంతస్తుల కోసం సూచికలు చూడండి."
    : label ? `${label}. నడక మార్గం అంచనా మాత్రమే. క్యాంపస్‌లో సూచికలు చూడండి.`
    : "3D క్యాంపస్ మ్యాప్‌లో నడక మార్గం కోసం ఒక ప్రదేశం ఎంచుకోండి.";
  const hi = unavailable
    ? "रास्ता साफ़ नहीं है। मेन गेट या CSE ब्लॉक जैसी जगह पूछें। कमरों और मंज़िलों के लिए कैंपस के संकेत देखें।"
    : label ? `${label}। पैदल रास्ता अनुमानित है। कैंपस के संकेत देखें।`
    : "3D कैंपस मैप पर पैदल रास्ता देखने के लिए कोई जगह चुनें।";
  const target: NavigationTarget = {
    href, badge: "BVCITS", titleEn: label ?? "3D campus map", titleTe: label ?? "3D క్యాంపస్ మ్యాప్",
    descriptionEn: "Use your location or choose a campus starting point.",
    descriptionTe: "మీ లొకేషన్ వాడండి లేదా క్యాంపస్‌లో ప్రారంభ స్థలం ఎంచుకోండి.",
  };
  return {
    topic: "location", mapHref: unavailable ? null : href,
    replyEnglish: en, replyTelugu: te, replyHindi: hi, spokenEnglish: en, spokenTelugu: te, spokenHindi: hi,
    actionCards: [{ type: "website_navigator", payload: target }],
    quickReplies: [], isFallback: !!unavailable,
    context: { lastTopic: "location", lastDeptKey: to?.id === "cse" ? "cse" : previous.lastDeptKey, turnCount: previous.turnCount + 1 },
  };
}
