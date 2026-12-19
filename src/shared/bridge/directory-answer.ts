import { campusDirectory, type CampusRecordId } from "@/shared/data/campus-directory";
import { normalize } from "@/shared/campus-agent/normalize";
import type { Lang } from "./shared";

export function isPrivateCampusQuestion(question: string): boolean {
  return /\b(?:password|otp|secret|home address|(?:private|personal) (?:phone|number|mobile|cell|whatsapp|email|address|contact)|student (?:phone|mobile|email|records?))\b|పాస్‌వర్డ్|వ్యక్తిగత|पासवर्ड|निजी/u.test(normalize(question));
}

/** Match public directory subjects precisely before using the general campus search. */
export function findCampusRecords(question: string): CampusRecordId[] {
  if (isPrivateCampusQuestion(question)) return [];
  const q = normalize(question.normalize("NFKC").replace(/[\u200c\u200d]/gu, "").replace(/([a-z])(?=\p{Script=Telugu})/giu, "$1 "));
  const says = (pattern: RegExp) => pattern.test(q);
  const records = new Set<CampusRecordId>();

  const contact = says(/\b(?:contact|email|e mail|telephone|phone|mobile|call|number|reach)\b|సంప్రదిం|ఫోన్|నంబర్|ఈమెయిల్|మెయిల్|కాల్|संपर्क|फ़ोन|फोन|नंबर|ईमेल|कॉल/u);
  const head = says(/\b(?:hod|h o d|head of (?:the )?department|department head|head of (?:cse|csc|computer science|civil)|(?:cse|csc|civil) head|heads? (?:the )?(?:cse|csc|ece|eee|civil) department)\b|విభాగాధిపతి|హెచ్ ?ఓ ?డ[ీి]|एचओडी|एच ओ डी|विभागाध्यक्ष/u);
  const cseCore = says(/\b(?:cse|csc|c s e|computer science(?: and engineering)?)\b|సీఎస్ఈ|సిఎస్ఈ|సీఎస్సీ|కంప్యూటర్ సైన్స్|सीएसई|कंप्यूटर साइंस/u)
    && !says(/\b(?:aids|aiml|ai ds|ai ml|artificial intelligence|data science|machine learning and data)\b|డేటా సైన్స్|डेटा साइंस/u);
  const csePerson = says(/\bkatikireddy srinivas\b/u);
  if ((cseCore && head) || csePerson) records.add(contact ? "cseContact" : "cseHead");
  if (head && says(/\bcivil\b|సివిల్|सिविल/u)) records.add("civilHead");
  if (head && says(/\b(?:ece|electronics and communication(?: engineering)?)\b|ఈసీఈ|ईसीई/u)) records.add("eceHead");
  if (head && says(/\b(?:eee|electrical and electronics(?: engineering)?)\b|ఈఈఈ|ईईई/u)) records.add("eeeHead");
  if (head && says(/\b(?:aids|aiml|ai ds|ai ml|ai and ds|ai and ml|artificial intelligence|data science)\b|డేటా సైన్స్|डेटा साइंस/u)) records.add("aiHead");
  if (cseCore && !head && says(/\bfaculty (?:list|directory|profiles?)\b|\blist (?:of )?(?:cse )?(?:faculty|professors)\b|అధ్యాపకుల జాబితా|संकाय सूची|शिक्षकों की सूची/u)) {
    records.add("cseFaculty");
  }

  const placement = says(/\b(?:placements?|recruitment|campus drives?)\b|ప్లేస్మెంట్|నియామక|प्लेसमेंट|भर्ती/u);
  const corporate = says(/\bcorporate relations\b|\bm srinivasa rao\b|కార్పొరేట్ సంబంధ|कॉर्पोरेट संबंध/u);
  const placementOfficer = says(/\b(?:tpo|t p o|training officer|placement (?:officer|in charge|head|coordinator)|(?:a p v d l|apvdl) kumar)\b|ప్లేస్మెంట్ (?:అధికారి|ఆఫీసర్)|టీపీఓ|प्लेसमेंट (?:अधिकारी|ऑफिसर)|टीपीओ/u);
  if (corporate) records.add("corporateRelations");
  if (placementOfficer || (placement && contact && !corporate)) records.add("placementOfficer");
  if (placement && says(/\b2024 (?:2025|25)\b/u)) records.add("placement2024");
  if (!placementOfficer && !contact && placement && says(/\b(?:training|training cell|placement cell|placement support|career guidance|prepare|preparation)\b|శిక్షణ|మార్గదర్శక|प्रशिक्षण|मार्गदर्शन/u)) {
    records.add("placementSupport");
  }

  if (says(/\bprincipal\b|ప్రిన్సిపాల్|प्राचार्य|प्रिंसिपल/u)) records.add("principal");
  if (says(/\b(?:college office|office hours|general office|reception)\b|కళాశాల కార్యాలయం|రిసెప్షన్|कॉलेज कार्यालय|रिसेप्शन/u)) {
    records.add("collegeOffice");
  }
  if (contact && says(/\b(?:admissions?|enquiry|krishna rao)\b|ప్రవేశా|అడ్మిషన్|प्रवेश|एडमिशन/u)) records.add("admissionsContact");

  const exam = says(/\b(?:exams?|examinations?|coe)\b|పరీక్ష|परीक्षा/u);
  if (says(/\b(?:examination controller|controller of (?:exams|examinations)|coe)\b|పరీక్షల నియంత్రణాధికారి|परीक्षा नियंत्रक/u) || (exam && contact)) {
    records.add("examOffice");
  }
  if ((exam || says(/\b(?:semester|jntuk|autonomous|bvcits) (?:exam )?results?\b|సెమిస్టర్ ఫలిత|सेमेस्टर परिणाम/u)) &&
      says(/\bresults?\b|ఫలిత|रिजल्ट|परिणाम/u) && says(/\b(?:where|link|page|website|portal|view|check|download)\b|లింక్|ఎక్కడ|వెబ్‌సైట్|ఎలా చూడాలి|लिंक|कहाँ|वेबसाइट|देखें/u) &&
      !says(/\b(?:when|date|deadline|tomorrow)\b|ఎప్పుడు|कब|तारीख/u)) {
    records.add("examResults");
  }

  const library = says(/\blibrary\b|గ్రంథాలయ|లైబ్రరీ|पुस्तकालय|लाइब्रेरी/u);
  const borrowing = says(/\b(?:borrow(?:ing)?|loans?|renew(?:al)?|circulation|return (?:a )?book|book return|issue (?:a )?books?)\b|పుస్తకాలు తీసు|పుస్తక (?:జారీ|స్వీకరణ)|కౌంటర్|किताबें ले|किताब लौट|पुस्तक (?:लेना|लौटाना)|लेन देन/u);
  if (says(/\blibrarian\b|గ్రంథపాలక|पुस्तकालयाध्यक्ष/u)) records.add("librarian");
  if (library && borrowing) records.add("libraryBorrowing");
  if (library && !borrowing && says(/\b(?:open(?:ing)?|clos(?:e[sd]?|ing)|hours|timings?|sunday|holidays?)\b|తెరుచు|తెరుస్తు|సమయం|వేళ|रविवार|समय|खुल|बंद/u)) {
    records.add("libraryHours");
  }
  if (library && !borrowing && says(/\b(?:digital|resources|catalogue|catalog|opac|delnet|facilities|study rooms?|question papers?)\b|డిజిటల్|వనరులు|డెల్‌నెట్|डिजिटल|संसाधन|सुविधा|कैटलॉग/u)) {
    records.add("libraryResources");
  }

  if (says(/\b(?:grievance|file a complaint|report (?:bullying|harassment|ragging)|anti ragging)\b|ఫిర్యాదు|ర్యాగింగ్|शिकायत|रैगिंग/u)) records.add("grievance");
  if (says(/\b(?:bus fleet|number of buses|how many buses|hostel capacity)\b|బస్సుల సంఖ్య|ఎన్ని బస్సులు|कितनी बसें|बसों की संख्या/u)) records.add("infrastructure");
  if (says(/^(?:bvcits|bvcits details|about bvcits|tell me about (?:bvcits|the college)|college overview)$|\b(?:bvcits full form|full form of bvcits|bvcits established|(?:when|year).*(?:college|bvcits).*(?:established|founded|started))\b|bvcits గురించి|bvcits के बारे में/u)) records.add("institute");
  return [...records].slice(0, 3);
}

export function readCampusRecords(ids: readonly CampusRecordId[]) {
  if (!ids.length) return null;
  const records = ids.map(id => campusDirectory[id]);
  const sources = records.flatMap(record => record.sources);
  return {
    en: records.map(record => record.answer.en).join("\n\n"),
    te: records.map(record => record.answer.te).join("\n\n"),
    hi: records.map(record => record.answer.hi).join("\n\n"),
    citations: [...new Map(sources.map(source => [source.url, source])).values()],
  };
}

export function directoryAnswer(question: string, lang: Lang) {
  const record = readCampusRecords(findCampusRecords(question));
  return record && { answer: record[lang], citations: record.citations };
}

export function followUpCampusRecord(question: string, previous?: CampusRecordId): CampusRecordId | undefined {
  // Only short, unambiguous contact follow-ups inherit a person from the previous turn.
  if (!previous || isPrivateCampusQuestion(question)) return;
  const q = normalize(question);
  if (!/^(?:(?:and |what about |what is |whats |give me |tell me |can i have )?(?:his |her |their |the )?(?:phone(?: number)?|contact(?: details)?|email(?: address)?|mobile(?: number)?|number)|ఫోన్ నంబర్|ఈమెయిల్|फोन नंबर|ईमेल)(?: please)?$/u.test(q)) return;
  if (previous === "cseHead" || previous === "cseContact") return "cseContact";
  if (previous === "placementOfficer" || previous === "corporateRelations" || previous === "principal" ||
      previous === "examOffice" || previous === "admissionsContact") return previous;
}
