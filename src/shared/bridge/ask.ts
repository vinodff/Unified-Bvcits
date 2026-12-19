import { BUS_ROUTES, BVCITS_META as campus, FEE_STRUCTURE } from "@/shared/data/bvcits-bot-knowledge";
import { allDepartments, deptUrl, LIVE_ROUTES, resolveDepartment } from "@/shared/campus-agent/catalog";
import { matchTopics } from "@/shared/campus-agent/intents";
import { hasAlias, normalize, tokenize } from "@/shared/campus-agent/normalize";
import { tri, type Lang } from "./shared";
import { infrastructurePdf } from "./public-sources";
import { directoryAnswer, isPrivateCampusQuestion } from "./directory-answer";

export interface CampusAnswer {
  answer: string;
  citations: { title: string; url: string }[];
  language: Lang;
  handoff?: { office: string; phone: string; email: string };
}

export function sourceNames(lang: Lang) {
  return {
    college: tri(lang, "College directory", "కళాశాల వివరాలు", "कॉलेज निर्देशिका"),
    fees: tri(lang, "Annual fees", "వార్షిక ఫీజులు", "वार्षिक शुल्क"),
    transport: tri(lang, "Bus routes and fares", "బస్సు మార్గాలు, ఛార్జీలు", "बस मार्ग और किराया"),
    departments: tri(lang, "Departments and intake", "విభాగాలు, సీట్లు", "विभाग और सीटें"),
    placements: tri(lang, "Placement report", "ప్లేస్‌మెంట్ నివేదిక", "प्लेसमेंट रिपोर्ट"),
  };
}

// Use the same English and Telugu search index as the public campus assistant.
const aliases: [RegExp, string][] = [
  [/फीस|शुल्क|खर्च|ఫీస్/, "fees"], [/\bhostels\b|हॉस्टल|छात्रावास/, "hostel"], [/बस |परिवहन|किराया|बस$/, "bus"],
  [/प्रवेश|दाखिला|कोड|కోడ్|కౌన్సిలింగ్|దరఖాస్తు|आवेदन/, "admission"], [/सीट|సీటు/, "seats"], [/शिक्षक|प्राध्यापक/, "faculty"],
  [/नौकरी|कंपनी|पैकेज|प्लेसमेंट|ప్లేస్మెంట్|ప్యాకేజ/, "placements"], [/फोन|संपर्क|ईमेल/, "phone"],
  [/पता|स्थान|कहाँ/, "location"], [/मान्यता|नैक/, "accreditation"], [/पाठ्यक्रम/, "syllabus"],
  [/परीक्षा|परिणाम|अंक|పరీక్ష/, "results"], [/पुस्तकालय|लाइब्रेरी|గ్రంథాలయ/, "library"],
  [/सीएसई|సీఎస్ఈ/, "cse"], [/एमबीए|ఎంబిఏ|ఎంబీఏ/, "mba"], [/एमसीए|ఎంసిఏ|ఎంసీఏ/, "mca"], [/बीटेक|బీటెక్/, "btech"],
  [/కాకినాడ|काकीनाडा/, "kakinada"], [/అమలాపురం|अमलापुरम/, "amalapuram"], [/రాజమండ్రి|राजमुंदरी/, "rajahmundry"],
  [/రావులపాలెం/, "ravulapalem"], [/రాజోలు/, "razole"], [/పాలకొల్లు/, "palakollu"],
];

/** Retrieve public records only. Never send a student's question or profile to a model. */
export function answerCampus(query: string, lang?: Lang): CampusAnswer {
  // Split mixed-script forms like CSEలో before resolving the department.
  const q = normalize(query.slice(0, 400).replace(/([a-z])(?=\p{Script=Telugu})/giu, "$1 "));
  const language = lang ?? (/\p{Script=Telugu}/u.test(q) ? "te" : /\p{Script=Devanagari}/u.test(q) ? "hi" : "en");
  const t = (en: string, te: string, hi: string) => tri(language, en, te, hi);
  const sources = sourceNames(language);
  const tokens = tokenize(q).filter(word => word !== "me");
  for (const [pattern, alias] of aliases) if (pattern.test(q)) tokens.push(alias);
  const matches = matchTopics(tokens);
  const topics = new Set(matches.map(m => m.topic));
  // Broad aliases such as "how much" or "code" need another subject to support an answer.
  const feeQuestion = matches.some(m => m.topic === "fees" && m.hits.some(hit => hit !== "how much"));
  const admissionsQuestion = matches.some(m => m.topic === "admissions" &&
    m.hits.some(hit => hit !== "engineering" && hit !== "code")) ||
    /\b(?:college|institution|bvcits) code\b/.test(q);
  const exams = (topics.has("results") && !topics.has("accreditation")) ||
    (/\bexams?\b/.test(q) && !/\bentrance exam\b/.test(q));
  const dept = resolveDepartment(tokens);
  const cite = (answer: string, section: keyof typeof sources, extra?: { title: string; url: string }): CampusAnswer => ({
    answer, language,
    citations: [{ title: sources[section], url: "/campus-records#" + section }, ...(extra ? [extra] : [])],
  });
  const office = topics.has("transport") ? t("Transport office", "రవాణా కార్యాలయం", "परिवहन कार्यालय")
    : topics.has("hostel") ? t("Hostel office", "హాస్టల్ కార్యాలయం", "छात्रावास कार्यालय")
    : topics.has("library") ? t("Library", "గ్రంథాలయం", "पुस्तकालय")
    : exams ? t("Examination cell", "పరీక్షల విభాగం", "परीक्षा विभाग")
    : topics.has("placements") ? t("Placement cell", "ప్లేస్‌మెంట్ విభాగం", "प्लेसमेंट विभाग")
    : feeQuestion || /refund|payment|छात्रवृत्ति/.test(q) ? t("Accounts office", "ఖాతాల విభాగం", "लेखा विभाग")
    : admissionsQuestion || topics.has("intake") ? t("Admissions office", "ప్రవేశాల విభాగం", "प्रवेश कार्यालय")
    : dept ? dept.short + t(" department", " విభాగం", " विभाग")
    : t("College office", "కళాశాల కార్యాలయం", "कॉलेज कार्यालय");
  function refer(extra?: {title: string; url: string}): CampusAnswer {
    const phone = campus.principalPhone;
    const email = campus.email;
    const message = t(
      "I couldn't verify this in the college records. Ask reception to connect you to the " + office + ".",
      "కళాశాల రికార్డుల్లో ఈ సమాచారం నిర్ధారించలేకపోయాను. రిసెప్షన్‌కు ఫోన్ చేసి " + office + "తో మాట్లాడండి.",
      "कॉलेज के दस्तावेज़ों में इसकी पुष्टि नहीं हुई। रिसेप्शन से " + office + " में बात कराने को कहें।"
    );
    return { ...cite(message + " " + phone + " · " + email, "college", extra), handoff: { office, phone, email } };
  }

  if (isPrivateCampusQuestion(q)) return refer();
  const directory = directoryAnswer(q, language);
  if (directory) return { ...directory, language };
  if (topics.has("library")) return refer({ title: office, url: LIVE_ROUTES.library });
  if (exams) {
    return refer({ title: office, url: LIVE_ROUTES.examinationsAutonomous });
  }
  if (/deadline|last date|cut ?off|refund|scholarship|reimbursement|jvd|eligib|balance|payment|due|paid|vacan|available seats|remaining|timing|time table|when|hours|tomorrow|today|nirf|గడువు|తేదీ|ఎప్పుడు|సమయం|స్కాలర్|బకాయి|कब|तारीख|समय|छात्रवृत्ति|बकाया/.test(q) ||
      /password|otp|private|personal|attendance|menu|curfew|secret|login|verification code|password reset/.test(q) ||
      topics.has("timetable") || topics.has("appointment") || topics.has("hod_contact")) return refer();
  // Facts transcribed from the college's published infrastructure report, page 2.
  // The PDF is dated evidence, so current availability still goes through the office.
  const infrastructureFact = /(?:number of|how many|ఎన్ని|कितने|कितनी|సంఖ్య|capacity|సామర్థ్యం|क्षमता)/.test(q)
    ? /classrooms?|class rooms?|తరగతి గదు|कक्षाएँ|कक्षाएं/.test(q)
      ? t("The infrastructure report lists 50 classrooms.", "మౌలిక వసతుల నివేదికలో 50 తరగతి గదులు ఉన్నాయి.", "बुनियादी ढाँचे की रिपोर्ट में 50 कक्षाएँ दर्ज हैं।")
      : /laborator|\blabs?\b|ప్రయోగశాల|प्रयोगशाला/.test(q)
        ? t("The infrastructure report lists 46 laboratories.", "మౌలిక వసతుల నివేదికలో 46 ప్రయోగశాలలు ఉన్నాయి.", "बुनियादी ढाँचे की रिपोर्ट में 46 प्रयोगशालाएँ दर्ज हैं।")
        : topics.has("hostel") && /capacity|సామర్థ్యం|क्षमता/.test(q)
          ? t("The report lists a capacity of 150 in each of the boys’ and girls’ hostels.", "బాలుర, బాలికల హాస్టళ్లలో ఒక్కోదానిలో 150 మంది సామర్థ్యం ఉందని నివేదిక పేర్కొంది.", "रिपोर्ट के अनुसार लड़कों और लड़कियों के छात्रावास में 150-150 की क्षमता है।")
          : undefined
    : undefined;
  if (infrastructureFact && !feeQuestion) return {
    answer: infrastructureFact,
    language,
    citations: [{
      title: t("Infrastructure report · page 2", "మౌలిక వసతుల నివేదిక · పేజీ 2", "बुनियादी ढाँचे की रिपोर्ट · पृष्ठ 2"),
      url: infrastructurePdf + "#page=2",
    }],
  };
  if (topics.has("transport")) {
    const route = BUS_ROUTES.find(r => r.stops.some(stop => {
      const place = normalize(stop).replace(/ (?:rtc|clock tower|bus stand|centre|junction|kotipalli).*$/, "");
      return place !== "campus" && place !== "batlapalem campus" && hasAlias(tokens, place);
    }));
    if (!route) return refer();
    return cite(route.stops.join(" → ") + ". " + t("Annual bus fee", "వార్షిక బస్సు ఫీజు", "वार्षिक बस शुल्क") + " " + route.annualFee.split(" /")[0] + ".", "transport");
  }
  if (topics.has("hostel") && !topics.has("fees") && !/rent|భోజనం|भोजन/.test(q)) {
    if (!/available|boys|girls|accommodation|separate|వసతి|అబ్బాయ|అమ్మాయ|छात्राओं|लड़क/.test(q)) return refer();
    return cite(t("BVCITS lists separate hostels for boys and girls. Confirm room availability with reception.",
      "అబ్బాయిలకు, అమ్మాయిలకు వేర్వేరు హాస్టళ్లు ఉన్నాయి. గదుల లభ్యతను రిసెప్షన్‌తో నిర్ధారించండి.",
      "लड़कों और लड़कियों के लिए अलग छात्रावास हैं। कमरों की उपलब्धता की पुष्टि रिसेप्शन से करें।"), "fees");
  }
  if (topics.has("hostel") || feeQuestion) {
    const key = topics.has("hostel") ? "hostel" : /management|category b|మేనేజ్|मैनेजमेंट/.test(q) ? "management"
      : /lateral|ecet/.test(q) ? "ecet" : /diploma|polytechnic|డిప్లొమా|डिप्लोमा/.test(q) ? "polytechnic"
      : dept?.key ?? (/\bb ?tech\b|eapcet|eamcet/.test(tokens.join(" ")) ? "btech" : "");
    const row = FEE_STRUCTURE.find(f => f.appliesTo.includes(key));
    if (!row) return refer();
    const label = key === "hostel" ? t("Hostel including meals", "భోజనంతో సహా హాస్టల్", "भोजन सहित छात्रावास") : row.program;
    return cite(label + " · " + t("Annual fee", "వార్షిక ఫీజు", "वार्षिक शुल्क") + " " + row.tuitionFeePerYear.split(" /")[0] +
      (key === "management" || key === "hostel" ? "" : " · " + row.category) +
      t(". Confirm current fees with admissions.", ". తాజా ఫీజులను ప్రవేశాల విభాగంతో నిర్ధారించుకోండి.", "। प्रवेश कार्यालय से मौजूदा शुल्क की पुष्टि करें।"), "fees");
  }
  if (topics.has("placements")) {
    if (dept || /\b20(?!26)\d\d\b/.test(q)) return refer();
    if (/recruit|compan|కంపెనీ|कंपनी/.test(q)) return cite(t("Recruiters include ", "నియామక సంస్థలు ", "भर्ती करने वाली कंपनियाँ ") + campus.topRecruiters.join(", "), "placements");
    return cite(t("Highest package ", "అత్యధిక ప్యాకేజీ ", "अधिकतम पैकेज ") + campus.highestPlacementPackage +
      t(". Average ", ". సగటు ", "। औसत ") + campus.averagePlacementPackage + ". 2026 · " + campus.totalPlacements2026, "placements");
  }
  if (topics.has("intake") || topics.has("faculty")) {
    if (!dept?.hod.intake) return refer();
    return cite(dept.short + " · " + dept.hod.intake + t(" approved seats and ", " ఆమోదిత సీట్లు, ", " स्वीकृत सीटें और ") +
      dept.hod.facultyCount + t(" faculty members.", " అధ్యాపకులు.", " शिक्षक।"), "departments");
  }
  if (topics.has("syllabus") && dept) {
    const title = dept.short + t(" syllabus", " సిలబస్", " पाठ्यक्रम");
    return cite(t("Open the department syllabus below.", "క్రింద విభాగం సిలబస్ తెరవండి.", "नीचे विभाग का पाठ्यक्रम खोलें।"), "departments", { title, url: deptUrl(dept.hod.deptSlug, "syllabus") });
  }
  if (topics.has("accreditation")) return cite(t("College accreditation", "కళాశాల గుర్తింపు", "कॉलेज मान्यता") + " · " + campus.accreditation, "college");
  if (topics.has("contact") && !/address|చిరునామా|पता/.test(q)) return cite(t("College reception", "కళాశాల రిసెప్షన్", "कॉलेज रिसेप्शन") + " · " + campus.principalPhone + " · " + campus.email, "college");
  if (admissionsQuestion && !topics.has("syllabus")) {
    const steps = /code|కోడ్|कोड/.test(q) ? "" : t(
      "B.Tech uses AP EAMCET or management quota, lateral entry uses AP ECET, and MBA and MCA use AP ICET. Submit certificates to admissions for verification. ",
      "బీటెక్‌కు AP EAMCET లేదా మేనేజ్‌మెంట్ కోటా, లేటరల్ ఎంట్రీకి AP ECET, MBA, MCAకు AP ICET వర్తిస్తాయి. ధృవీకరణకు ప్రవేశాల విభాగంలో సర్టిఫికెట్లు సమర్పించండి. ",
      "बीटेक के लिए AP EAMCET या प्रबंधन कोटा, लेटरल एंट्री के लिए AP ECET और MBA व MCA के लिए AP ICET है। सत्यापन के लिए प्रवेश कार्यालय में प्रमाणपत्र जमा करें। ");
    return cite(steps + t("Use counselling code ", "కౌన్సెలింగ్ కోడ్ ", "काउंसलिंग कोड ") + campus.counsellingCode +
      t(". For applications call ", ". దరఖాస్తుల కోసం సంప్రదించండి ", "। आवेदन के लिए कॉल करें ") + campus.admissionsHelpline, "college",
      { title: t("Admissions", "ప్రవేశాలు", "प्रवेश"), url: "/admissions" });
  }
  if (/courses|branches|departments|programs|programmes|కోర్సు|బ్రాంచ్|विभाग|कोर्स/.test(q)) return cite(
    t("Departments with seats", "సీట్లు ఉన్న విభాగాలు", "सीटों वाले विभाग") + " · " + allDepartments().filter(d => d.hod.intake).map(d => d.short).join(", "), "departments");
  if (topics.has("location") && /address|located|location|map|where is (?:the )?(?:college|campus|bvc)|చిరునామా|కళాశాల ఎక్కడ|కాలేజీ ఎక్కడ|कहाँ|पता/.test(q))
    return cite(t("College address", "కళాశాల చిరునామా", "कॉलेज का पता") + " · " + campus.campusLocation, "college");
  return refer();
}
