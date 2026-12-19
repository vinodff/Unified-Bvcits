import { tri, type BridgeRole, type Lang } from "../../shared/bridge/shared";

export function bridgeCards(role: BridgeRole, lang: Lang) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const staff = role === "staff", hod = role === "hod", admin = role === "admin";
  const cards = [
    { page: "circulars/create", show: hod, title: t("Create circular","సర్క్యులర్ రాయండి","परिपत्र बनाएँ"),
      description: t("Write a department notice and send it to the admin for publication","విభాగం నోటీసును రాసి ప్రచురణకు నిర్వాహకులకు పంపండి","विभाग की सूचना लिखकर प्रकाशन के लिए प्रशासक को भेजें") },
    { page: "circulars/request", show: staff, title: t("Request a circular","సర్క్యులర్ అభ్యర్థన","परिपत्र अनुरोध"),
      description: t("Draft a notice and send it to your HOD","ముసాయిదాను విభాగాధిపతికి పంపండి","मसौदा विभागाध्यक्ष को भेजें") },
    { page: "circulars/review", show: hod, title: t("Review staff requests","సిబ్బంది అభ్యర్థనల సమీక్ష","कर्मचारियों के अनुरोध जाँचें"),
      description: t("Edit, approve or return staff requests","అభ్యర్థనలను సవరించండి లేదా ఆమోదించండి","अनुरोध बदलें, स्वीकृत करें या लौटाएँ") },
    { page: "circulars/schedule", show: admin, title: t("Schedule publication","ప్రచురణ సమయం","प्रकाशन तय करें"),
      description: t("Publish approved circulars to the portal and Telegram","ఆమోదించిన సర్క్యులర్లను పోర్టల్, టెలిగ్రామ్‌లో ప్రచురించండి","स्वीकृत परिपत्र पोर्टल और टेलीग्राम पर भेजें") },
    { page: "circulars", show: true, title: t("Published circulars","ప్రచురించిన సర్క్యులర్లు","प्रकाशित परिपत्र"),
      description: t("Read or listen to published notices","ప్రచురించిన నోటీసులు చదవండి లేదా వినండి","प्रकाशित सूचनाएँ पढ़ें या सुनें") },
    { page: "circulars/history", show: staff || hod || admin, title: t("Circular history","సర్క్యులర్ చరిత్ర","परिपत्र इतिहास"),
      description: t("Track revisions, decisions and publication","మార్పులు, నిర్ణయాలు, ప్రచురణ వివరాలు","संशोधन, निर्णय और प्रकाशन देखें") },
    { page: "matches", show: true, title: t("Opportunity matches","మీకు సరిపోయే అవకాశాలు","उपयुक्त अवसर"),
      description: role === "student" ? t("See fit scores and why a listing matches","సరిపోలిక స్కోరు, కారణాలు తెలుసుకోండి","स्कोर और मिलान के कारण देखें")
        : t("Compare matches for sample student profiles","నమూనా విద్యార్థుల సరిపోలికలు చూడండి","नमूना प्रोफ़ाइल के मिलान की तुलना करें") },
    { page: "alerts", show: role === "student", title: t("Deadline alerts","గడువు హెచ్చరికలు","अंतिम तिथि अलर्ट"),
      description: t("Reminders three days before closing","ముగింపు తేదీకి మూడు రోజుల ముందు గుర్తింపు","अंतिम तिथि से तीन दिन पहले सूचना") },
    { page: "feedback", show: role === "student" || admin, title: t("Résumé feedback","రెజ్యూమే సలహాలు","रिज़्यूमे सुझाव"),
      description: t("Get a score and three ways to improve","స్కోరు, మెరుగుపరచడానికి మూడు సూచనలు","स्कोर और सुधार के तीन सुझाव") },
    { page: "ask", show: true, title: t("Ask CampusBridge","క్యాంపస్‌బ్రిడ్జ్‌ను అడగండి","कैंपसब्रिज से पूछें"),
      description: t("Chat or talk with the campus assistant · answers with sources","క్యాంపస్ సహాయకుడితో చాట్ లేదా మాట్లాడండి · ఆధారాలతో సమాధానాలు","कैंपस सहायक से चैट करें या बोलें · स्रोत सहित उत्तर") },
    { page: "audit", show: admin, title: t("Audit log","చర్యల చరిత్ర","ऑडिट लॉग"),
      description: t("See who changed what and when","ఎవరు ఎప్పుడు ఏమి మార్చారో చూడండి","किसने कब क्या बदला देखें") },
    { page: "channels", show: admin, title: t("Telegram & scheduler","టెలిగ్రామ్, షెడ్యూలర్","टेलीग्राम और शेड्यूलर"),
      description: t("Check deliveries, reminders and bot replies","పంపిన సందేశాలు, బాట్ జవాబులు చూడండి","संदेश, रिमाइंडर और बॉट उत्तर जाँचें") },
    { page: "access", show: admin, title: t("Department roles","విభాగం పాత్రలు","विभाग की भूमिकाएँ"),
      description: t("Assign staff and HOD access by department","విభాగానికి సిబ్బంది, అధిపతిని కేటాయించండి","विभाग के कर्मचारी और अध्यक्ष चुनें") },
  ] as const;
  // Some cards open an existing tool instead of a second copy of it:
  // the chat assistant, the student's Opportunities list and the Résumé Optimizer.
  const student = role === "student";
  const href = (page: string) => page === "ask" ? "/dashboard?assistant=1"
    : student && page === "matches" ? "/dashboard/opportunities"
    : student && page === "feedback" ? "/dashboard/resume#feedback"
    : "/dashboard/" + page;
  return cards.filter(item => item.show).map(item => ({ ...item, href: href(item.page) }));
}
