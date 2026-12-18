import type { Language, Tool } from "@/shared/bridge/tools/model";

const actions: Record<Language, Record<Tool, string>> = {
  en: { opportunities: "Find my top 5", resume: "Score résumé", exams: "Start practice", blog: "Create outline", marketing: "Plan campaign" },
  te: { opportunities: "ఉత్తమ 5 చూపించు", resume: "రెజ్యూమేకు స్కోరు ఇవ్వు", exams: "సాధన మొదలుపెట్టు", blog: "రూపరేఖ తయారుచేయి", marketing: "ప్రచార ప్రణాళిక రూపొందించు" },
  hi: { opportunities: "शीर्ष 5 दिखाएँ", resume: "रेज़्यूमे जाँचें", exams: "अभ्यास शुरू करें", blog: "रूपरेखा बनाएँ", marketing: "अभियान की योजना बनाएँ" },
};

export function labels(lang: Language) {
  function t(en: string, te: string, hi: string) {
    return lang === "te" ? te : lang === "hi" ? hi : en;
  }
  return {
    t, action: actions[lang],
    sample: t("Load example", "ఉదాహరణ చూడు", "उदाहरण भरें"),
    profile: t("Sample student", "నమూనా విద్యార్థి", "नमूना छात्र"),
    text: t("Résumé text", "రెజ్యూమే పాఠ్యం", "रेज़्यूमे का पाठ"),
    local: t("This check runs in your browser. Use English for scoring.", "మీ బ్రౌజర్‌లోనే పరిశీలిస్తాం. ఇంగ్లీషు వాడండి.", "जाँच आपके ब्राउज़र में होती है। अंग्रेज़ी में लिखें।"),
    feeds: t("Sample listings modelled on Unstop, Internshala and a campus sheet. All deadlines are examples.",
      "Unstop, Internshala, కళాశాల షీట్ ఆధారంగా రూపొందించిన నమూనాలు. గడువులు కూడా నమూనాలే.",
      "Unstop, Internshala और कॉलेज शीट पर आधारित नमूने। समय सीमाएँ भी उदाहरण हैं।"),
    matches: t("Your top 5 matches", "మీకు సరిపోయే 5 అవకాశాలు", "आपके लिए शीर्ष 5 अवसर"),
    alarm: t("Download a 3-day reminder", "3 రోజుల ముందు గుర్తు చేయడానికి డౌన్‌లోడ్ చేయండి", "3 दिन पहले का रिमाइंडर डाउनलोड करें"),
    ranking: t("Ranked by your skills, department, opportunity type and deadline.",
      "మీ నైపుణ్యాలు, విభాగం, అవకాశం రకం, గడువు ఆధారంగా క్రమం నిర్ణయించాం.",
      "क्रम आपके कौशल, विभाग, अवसर के प्रकार और समय सीमा पर आधारित है।"),
    alarms: t("Import the calendar file for a reminder 3 days before the sample deadline.",
      "గడువుకు 3 రోజుల ముందు గుర్తు చేయడానికి క్యాలెండర్ ఫైల్‌ను దిగుమతి చేయండి.",
      "समय सीमा से 3 दिन पहले सूचना के लिए कैलेंडर फ़ाइल इम्पोर्ट करें।"),
    score: t("Résumé score", "రెజ్యూమే స్కోరు", "रेज़्यूमे स्कोर"),
    improve: t("3 ways to improve", "మెరుగుపరచడానికి 3 సూచనలు", "सुधार के 3 सुझाव"),
    next: t("Next question", "తర్వాతి ప్రశ్న", "अगला प्रश्न"),
    done: t("Practice score", "సాధన స్కోరు", "अभ्यास का स्कोर"),
    right: t("Correct", "సరైన జవాబు", "सही"),
    answer: t("Correct answer", "సరైన సమాధానం", "सही उत्तर"),
    outline: t("Article outline", "వ్యాసం రూపరేఖ", "लेख की रूपरेखा"),
    plan: t("Campaign plan", "ప్రచార ప్రణాళిక", "अभियान की योजना"),
    clarify: t("Confirm before sharing", "పంచుకునే ముందు నిర్ధారించండి", "साझा करने से पहले पुष्टि करें"),
    speech: t("Read aloud", "చదివి వినిపించు", "सुनें"),
    stop: t("Stop", "ఆపు", "रोकें"),
    noSpeech: t("Speech is unavailable on this device.", "ఈ పరికరంలో వాయిస్ అందుబాటులో లేదు.", "इस डिवाइस पर आवाज़ उपलब्ध नहीं है।"),
    busy: t("Working…", "సిద్ధమవుతోంది…", "तैयार हो रहा है…"),
    error: t("Couldn’t run this preview. Check the input and try again.", "వివరాలు తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.", "विवरण जाँचें और फिर कोशिश करें।"),
  };
}
