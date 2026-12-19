import { can, capabilitiesFor, type Capability, type UserRole } from "@/shared/auth/roles";
import type { PortalAction } from "@/shared/data/portals";
import { publishedHref } from "@/shared/data/legacy-index";
import { tri, type Lang } from "../../shared/bridge/shared";

interface CapabilityCard {
  title: string;
  body: string;
  href: string;
  isAgent?: boolean;
  badge?: string;
}

export function legacyCards(role: UserRole, lang: Lang) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const cards: Partial<Record<Capability, CapabilityCard>> = {
    "marketing.studio": {
      title: t("Marketing Studio Agent", "మార్కెటింగ్ స్టూడియో ఏజెంట్", "मार्केटिंग स्टूडियो एजेंट"),
      body: t(
        "Plan, generate and schedule multi-platform campaigns with autonomous creative agents.",
        "వివిధ వేదికల కోసం ప్రచారాలను రూపొందించి, ప్రచురణ సమయం నిర్ణయించండి.",
        "अलग-अलग मंचों के लिए अभियान तैयार करें और प्रकाशन का समय तय करें।",
      ),
      href: "/admin/marketing-studio",
      isAgent: true,
      badge: t("Campaign Agent", "ప్రచార ఏజెంట్", "अभियान एजेंट"),
    },
    "blog.agent": can(role, "marketing.studio") ? {
      title: t("AI Blog Post Agent", "బ్లాగ్ రచన ఏజెంట్", "ब्लॉग लेखन एजेंट"),
      body: t(
        "Autonomous topic discovery, article drafting, SEO optimization, and live publishing.",
        "విషయాలు ఎంచుకోండి, వ్యాసాలు రాయండి, శోధన కోసం మెరుగుపరచి ప్రచురించండి.",
        "विषय खोजें, लेख लिखें, उन्हें खोज के लिए बेहतर बनाएँ और प्रकाशित करें।",
      ),
      href: "/admin/marketing-studio?section=blog",
      isAgent: true,
      badge: t("Editorial Agent", "సంపాదక ఏజెంట్", "संपादन एजेंट"),
    } : undefined,
    "exams.create": {
      title: t("Placement Portal Agent — Admin Console", "ప్లేస్‌మెంట్ పరీక్షల నిర్వహణ", "प्लेसमेंट परीक्षा प्रबंधन"),
      body: t(
        "Run the 5-agent AI pipeline: web research, question extraction, paper prediction, and generation.",
        "వెబ్‌లో పరిశోధించి, ప్రశ్నలను సేకరించి, నమూనా ప్రశ్నపత్రాలు తయారు చేయండి.",
        "वेब पर शोध करें, प्रश्न इकट्ठा करें और अभ्यास प्रश्नपत्र तैयार करें।",
      ),
      href: "/placement-portal/admin",
      isAgent: true,
      badge: t("Exam Research Agent", "పరీక్షల పరిశోధన ఏజెంట్", "परीक्षा शोध एजेंट"),
    },
    "opportunities.moderate": {
      title: t("Opportunities Agent", "అవకాశాల ఏజెంట్", "अवसर एजेंट"),
      body: t(
        "Autonomous web scouting, deduplication, scoring, and real-time liveness monitoring for tech internships & hackathons.",
        "ఇంటర్న్‌షిప్‌లు, హ్యాకథాన్‌లు వెతకండి. నకళ్లను తీసివేసి, దరఖాస్తు గడువు తనిఖీ చేయండి.",
        "इंटर्नशिप और हैकथॉन खोजें। दोहराव हटाएँ और आवेदन की स्थिति जाँचें।",
      ),
      href: "/dashboard/opportunities/agent",
      isAgent: true,
      badge: t("Discovery Agent", "అన్వేషణ ఏజెంట్", "खोज एजेंट"),
    },
    "exams.review": {
      title: t("Placement Portal — Review Workspace", "ప్లేస్‌మెంట్ పరీక్షల సమీక్ష", "प्लेसमेंट परीक्षा की समीक्षा"),
      body: t(
        "Faculty gate: approve predicted papers, edit questions and publish to students.",
        "ప్రశ్నలను సవరించి, నమూనా పత్రాలను ఆమోదించి, విద్యార్థులకు ప్రచురించండి.",
        "प्रश्न संपादित करें, अभ्यास प्रश्नपत्र स्वीकृत करें और उन्हें विद्यार्थियों के लिए प्रकाशित करें।",
      ),
      href: "/placement-portal/review",
    },
    "announcements.write": {
      title: t("Post an announcement", "ప్రకటన ప్రచురించండి", "घोषणा प्रकाशित करें"),
      body: t(
        "Publish a notice to students, parents or a specific department.",
        "విద్యార్థులు, తల్లిదండ్రులు లేదా ఒక విభాగం కోసం నోటీసు ప్రచురించండి.",
        "विद्यार्थियों, अभिभावकों या किसी विभाग के लिए सूचना प्रकाशित करें।",
      ),
      href: "/dashboard/announcements",
    },
    "academics.record": {
      title: t("My Classes", "నా తరగతులు", "मेरी कक्षाएँ"),
      body: t(
        "Mark attendance and enter results for the classes assigned to you.",
        "మీకు కేటాయించిన తరగతుల హాజరు, ఫలితాలు నమోదు చేయండి.",
        "अपनी कक्षाओं की उपस्थिति और परिणाम दर्ज करें।",
      ),
      href: "/dashboard/classes",
    },
    "academics.manage": {
      title: t("Academics overview", "విద్యా వివరాలు", "शैक्षणिक विवरण"),
      body: t(
        "Attendance, results and fee status across every class section.",
        "అన్ని తరగతుల హాజరు, ఫలితాలు, ఫీజుల స్థితి చూడండి.",
        "सभी कक्षाओं की उपस्थिति, परिणाम और शुल्क की स्थिति देखें।",
      ),
      href: "/dashboard/academics",
    },
    "enquiries.read": {
      title: t("Admission enquiries", "ప్రవేశాలపై విచారణలు", "प्रवेश संबंधी पूछताछ"),
      body: t(
        "Review enquiries from the website and track which are still waiting.",
        "వెబ్‌సైట్ ద్వారా వచ్చిన ప్రశ్నలు, సమాధానం ఇవ్వాల్సినవి చూడండి.",
        "वेबसाइट से आए प्रश्न देखें और पता करें कि किनके उत्तर बाकी हैं।",
      ),
      href: "/dashboard/enquiries",
    },
    "assistant.insights": {
      title: t("Campus Assistant Insights", "క్యాంపస్ సహాయకుడి విశ్లేషణ", "कैंपस सहायक का विश्लेषण"),
      body: t(
        "See the questions the campus assistant could not answer.",
        "క్యాంపస్ సహాయకుడు సమాధానం ఇవ్వలేకపోయిన ప్రశ్నలు చూడండి.",
        "वे प्रश्न देखें जिनका उत्तर कैंपस सहायक नहीं दे सका।",
      ),
      href: "/dashboard/insights",
    },
    "results.publish": {
      title: t("Results upload", "ఫలితాలు అప్‌లోడ్ చేయండి", "परिणाम अपलोड करें"),
      body: t(
        "Drop the examination branch's Excel sheet in, then publish it to students.",
        "పరీక్షల విభాగం ఎక్సెల్ ఫైల్‌ను అప్‌లోడ్ చేసి విద్యార్థులకు ఫలితాలు ప్రచురించండి.",
        "परीक्षा विभाग की एक्सेल फ़ाइल अपलोड करें और विद्यार्थियों के लिए परिणाम प्रकाशित करें।",
      ),
      href: "/admin/results",
    },
    "users.manage": {
      title: t("Manage users", "వినియోగదారుల నిర్వహణ", "उपयोगकर्ता प्रबंधन"),
      body: t(
        "Assign roles and deactivate accounts.",
        "పాత్రలు కేటాయించండి, ఖాతాలను నిలిపివేయండి.",
        "भूमिकाएँ सौंपें और खाते निष्क्रिय करें।",
      ),
      href: "/dashboard/users",
    },
    "certificates.generate": {
      title: t("Certificates", "ధ్రువపత్రాలు", "प्रमाणपत्र"),
      body: t("Generate certificates and review previous batches.", "ధ్రువపత్రాలు తయారు చేయండి, గత బ్యాచ్‌ల వివరాలు చూడండి.", "प्रमाणपत्र बनाएँ और पिछले बैच देखें।"),
      href: "/dashboard/certificates",
    },
  };
  return capabilitiesFor(role).flatMap(capability => cards[capability] ?? []);
}

// The staff and management portals share these links with the public site.
// Look them up by route so changing the order does not change their meaning.
const portalCopy: Record<string, [labelTe: string, labelHi: string, bodyTe: string, bodyHi: string]> = {
  "/examinations/autonomous/academic-calendars": [
    "విద్యా క్యాలెండర్లు", "शैक्षणिक कैलेंडर",
    "ప్రస్తుత విద్యా సంవత్సరపు బోధన ప్రణాళిక.", "चालू सत्र की शिक्षण समय-सारणी।",
  ],
  "/examinations/autonomous/academic-regulations": [
    "నిబంధనలు, పాఠ్య ప్రణాళిక", "नियम और पाठ्यक्रम",
    "ప్రస్తుత విద్యా నిబంధనలు, కోర్సు నిర్మాణం.", "वर्तमान शैक्षणिक नियम और पाठ्यक्रम की रूपरेखा।",
  ],
  "/student-resources/research-development-wing": [
    "పరిశోధన, అభివృద్ధి", "अनुसंधान और विकास",
    "ప్రచురణలు, పేటెంట్లు, నిధులు పొందిన ప్రాజెక్టులు.", "प्रकाशन, पेटेंट और वित्तपोषित परियोजनाएँ।",
  ],
  "/iqac/naac-ssr": [
    "అంతర్గత నాణ్యత విభాగం", "आंतरिक गुणवत्ता प्रकोष्ठ",
    "నాణ్యత విభాగం రికార్డులు, నివేదికల బాధ్యతలు.", "गुणवत्ता प्रकोष्ठ के अभिलेख और रिपोर्ट की ज़िम्मेदारियाँ।",
  ],
  "/iqac/strategic-development-plan": [
    "అభివృద్ధి ప్రణాళిక", "विकास योजना",
    "కళాశాల భవిష్యత్ ప్రణాళిక, లక్ష్యాలు.", "संस्थान की आगामी योजना और लक्ष्य।",
  ],
  "/nirf": [
    "జాతీయ ర్యాంకులు", "राष्ट्रीय रैंकिंग",
    "జాతీయ ర్యాంకుల కోసం సమర్పించిన వివరాలు.", "राष्ट्रीय रैंकिंग के लिए प्रस्तुत जानकारी और आँकड़े।",
  ],
  "/mandatory-disclosures": [
    "తప్పనిసరి వెల్లడి", "अनिवार्य प्रकटीकरण",
    "నిబంధనల ప్రకారం వెల్లడించిన పూర్తి వివరాలు.", "नियमों के अनुसार प्रकाशित सभी विवरण।",
  ],
  "/iqac/iqac-minutes-of-meeting": [
    "నాణ్యత విభాగం సమావేశాలు", "गुणवत्ता प्रकोष्ठ की बैठकें",
    "సమావేశ నిర్ణయాలు, వాటిపై తీసుకున్న చర్యలు.", "बैठकों के निर्णय और उन पर की गई कार्रवाई।",
  ],
};

const translatedLinks = new Map(Object.entries(portalCopy).map(([path, copy]) => [publishedHref(path), copy]));
export function portalLink(action: PortalAction, lang: Lang): PortalAction {
  const copy = translatedLinks.get(action.href);
  if (!copy) return action;
  return {
    ...action,
    label: tri(lang, action.label, copy[0], copy[1]),
    description: tri(lang, action.description, copy[2], copy[3]),
  };
}
