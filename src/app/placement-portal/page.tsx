import Link from "next/link";
import { getSessionUser } from "@/backend/auth/server";
import { canAttemptExam } from "@/shared/placement/attempt-access";
import { pageLanguage, type Translate } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

const pipeline = (t: Translate) => [
  {
    step: t("1 · Research", "1 · పరిశోధన", "1 · शोध"),
    title: t("Web Search Agent", "వెబ్ శోధన ఏజెంట్", "वेब खोज एजेंट"),
    text: t("Scans the real internet for the exam's latest pattern, syllabus, marking scheme and previous-year questions — official sites, forums and student discussions.",
      "పరీక్ష తాజా విధానం, సిలబస్, మార్కుల పద్ధతి, గత సంవత్సరాల ప్రశ్నల కోసం అసలు ఇంటర్నెట్‌ను వెతుకుతుంది — అధికారిక సైట్లు, ఫోరమ్‌లు, విద్యార్థుల చర్చలు.",
      "परीक्षा के नए पैटर्न, पाठ्यक्रम, अंक योजना और पिछले वर्षों के प्रश्नों के लिए असली इंटरनेट खोजता है — आधिकारिक साइटें, फ़ोरम और विद्यार्थियों की चर्चाएँ।"),
  },
  {
    step: t("2 · Extract & Process", "2 · సంగ్రహణ & ప్రాసెసింగ్", "2 · निष्कर्षण और प्रोसेसिंग"),
    title: t("Data Agents", "డేటా ఏజెంట్లు", "डेटा एजेंट"),
    text: t("Extracts questions from pages and PDFs, removes duplicates, and categorises everything by topic and difficulty into a structured bank.",
      "పేజీలు, PDFల నుండి ప్రశ్నలు తీసి, నకిలీలు తొలగించి, అంశం, కఠినత వారీగా ఒక ప్రశ్నల బ్యాంక్‌గా వర్గీకరిస్తుంది.",
      "पेजों और PDF से प्रश्न निकालता है, दोहराव हटाता है और सबको विषय व कठिनाई के अनुसार प्रश्न बैंक में बाँटता है।"),
  },
  {
    step: t("3 · AI Exam Reviewer", "3 · AI పరీక్ష సమీక్షకుడు", "3 · AI परीक्षा समीक्षक"),
    title: t("30 years of experience", "30 ఏళ్ల అనుభవం", "30 वर्षों का अनुभव"),
    text: t("Analyses weightage, trends and frequently-tested concepts to predict what the next paper will actually look like.",
      "వెయిటేజ్, ధోరణులు, తరచుగా అడిగే అంశాలను విశ్లేషించి తదుపరి ప్రశ్నపత్రం ఎలా ఉంటుందో అంచనా వేస్తుంది.",
      "वेटेज, रुझान और बार-बार पूछे गए विषयों का विश्लेषण कर अगले प्रश्नपत्र का अनुमान लगाता है।"),
  },
  {
    step: t("4 · Faculty Review", "4 · అధ్యాపకుల సమీక్ష", "4 · शिक्षक समीक्षा"),
    title: t("Human gate", "మానవ ఆమోదం", "मानवीय स्वीकृति"),
    text: t("A faculty reviewer edits, removes or adds questions, then approves the paper. AI predicts — people decide.",
      "అధ్యాపకులు ప్రశ్నలను సవరించి, తొలగించి లేదా జోడించి ప్రశ్నపత్రాన్ని ఆమోదిస్తారు. AI అంచనా వేస్తుంది — నిర్ణయం మనుషులది.",
      "शिक्षक प्रश्न संपादित करते, हटाते या जोड़ते हैं और फिर प्रश्नपत्र स्वीकृत करते हैं। AI अनुमान लगाता है — निर्णय लोग लेते हैं।"),
  },
  {
    step: t("5 · Secure Exam", "5 · సురక్షిత పరీక్ష", "5 · सुरक्षित परीक्षा"),
    title: t("Real-exam environment", "అసలు పరీక్ష వాతావరణం", "असली परीक्षा जैसा वातावरण"),
    text: t("Full-screen lock, tab-switch detection, copy-paste blocking, webcam monitoring and an auto-submitting timer.",
      "ఫుల్‌స్క్రీన్ లాక్, ట్యాబ్ మార్పు గుర్తింపు, కాపీ-పేస్ట్ నిరోధం, వెబ్‌క్యామ్ పర్యవేక్షణ, స్వయంచాలక సమర్పణ టైమర్.",
      "फ़ुलस्क्रीन लॉक, टैब बदलने की पहचान, कॉपी-पेस्ट रोक, वेबकैम निगरानी और अपने आप जमा करने वाला टाइमर।"),
  },
  {
    step: t("6 · Results & Analytics", "6 · ఫలితాలు & విశ్లేషణ", "6 · परिणाम और विश्लेषण"),
    title: t("Data-driven insight", "డేటా ఆధారిత అవగాహన", "डेटा-आधारित जानकारी"),
    text: t("Score, percentile, section-wise and topic-wise performance, and time analysis — every attempt feeds the next prediction.",
      "స్కోరు, పర్సెంటైల్, విభాగం, అంశం వారీ ప్రదర్శన, సమయ విశ్లేషణ — ప్రతి ప్రయత్నం తదుపరి అంచనాకు ఉపయోగపడుతుంది.",
      "अंक, पर्सेंटाइल, खंड व विषयवार प्रदर्शन और समय विश्लेषण — हर प्रयास अगले अनुमान को बेहतर बनाता है।"),
  },
];

export default async function PlacementPortalLanding() {
  const user = await getSessionUser();
  const { t } = await pageLanguage();
  const cta = !user
    ? { href: "/login?next=/placement-portal/exams", label: t("Sign in to get started", "ప్రారంభించడానికి సైన్ ఇన్ చేయండి", "शुरू करने के लिए साइन इन करें") }
    : canAttemptExam(user.role)
      ? { href: "/placement-portal/exams", label: t("Open your exam dashboard", "మీ పరీక్షల డాష్‌బోర్డ్ తెరవండి", "अपना परीक्षा डैशबोर्ड खोलें") }
      : { href: "/dashboard", label: t("Back to dashboard", "డాష్‌బోర్డ్‌కు తిరిగి వెళ్ళండి", "डैशबोर्ड पर वापस जाएँ") };

  return (
    <div>
      {/* Hero */}
      <section className="rounded-3xl border border-surface-border bg-gradient-to-br from-white via-surface-subtle to-surface-form p-6 shadow-card sm:p-12 sm:py-16">
        <div className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-goldLight/20 px-3 py-1 text-xs font-bold uppercase tracking-[0.2em] text-goldDark">
          {t("Placement Preparation Portal Agent", "ప్లేస్‌మెంట్ సన్నద్ధత పోర్టల్ ఏజెంట్", "प्लेसमेंट तैयारी पोर्टल एजेंट")}
        </div>
        <h1 className="mt-4 max-w-3xl font-display text-3xl font-extrabold leading-tight text-navy sm:text-5xl">
          {t("AI-powered predicted exam papers, reviewed by faculty, attempted like the real thing.", "AI అంచనా ప్రశ్నపత్రాలు, అధ్యాపకుల సమీక్షతో, అసలు పరీక్షలాగే రాయండి.", "AI से अनुमानित प्रश्नपत्र, शिक्षकों द्वारा समीक्षित, असली परीक्षा की तरह दें।")}
        </h1>
        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
          {t("Enter an exam name — TCS NQT, Wipro NLTH, Infosys SP. The system researches real patterns and previous-year questions, a senior AI reviewer builds a predicted paper, faculty approve it, and you practise in a fully proctored exam environment.", "పరీక్ష పేరు ఇవ్వండి — TCS NQT, Wipro NLTH, Infosys SP. వ్యవస్థ అసలు విధానాలు, గత ప్రశ్నలను పరిశోధిస్తుంది, సీనియర్ AI సమీక్షకుడు అంచనా పత్రం తయారు చేస్తాడు, అధ్యాపకులు ఆమోదిస్తారు, మీరు పూర్తి పర్యవేక్షణలో సాధన చేస్తారు.", "परीक्षा का नाम दें — TCS NQT, Wipro NLTH, Infosys SP। सिस्टम असली पैटर्न और पिछले प्रश्न खोजता है, वरिष्ठ AI समीक्षक अनुमानित प्रश्नपत्र बनाता है, शिक्षक स्वीकृत करते हैं और आप पूरी निगरानी में अभ्यास करते हैं।")}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={cta.href}
            className="rounded-xl bg-gold px-6 py-3 font-display text-sm font-bold text-navy shadow-sm transition hover:-translate-y-0.5 hover:bg-gold-400"
          >
            {cta.label}
          </Link>
          {!user && (
            <Link
              href="/signup?next=/placement-portal/exams"
              className="rounded-xl border border-surface-border bg-white px-6 py-3 font-display text-sm font-bold text-navy shadow-xs transition hover:border-gold hover:bg-surface-subtle"
            >
              {t("Create a student account", "విద్యార్థి ఖాతా సృష్టించండి", "विद्यार्थी खाता बनाएँ")}
            </Link>
          )}
        </div>
        <div className="mt-10 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            ["5", t("AI agents in the pipeline", "పైప్‌లైన్‌లో AI ఏజెంట్లు", "पाइपलाइन में AI एजेंट")],
            [t("Real", "అసలు", "असली"), t("internet research", "ఇంటర్నెట్ పరిశోధన", "इंटरनेट शोध")],
            ["0", t("leaked answers to students", "విద్యార్థులకు లీకైన జవాబులు", "विद्यार्थियों तक लीक उत्तर")],
            ["100%", t("faculty-approved before publish", "ప్రచురణకు ముందు అధ్యాపకుల ఆమోదం", "प्रकाशन से पहले शिक्षक-स्वीकृत")],
          ].map(([value, label]) => (
            <div key={label} className="rounded-2xl border border-surface-border bg-white p-4 shadow-xs">
              <p className="font-display text-xl font-extrabold text-goldDark">{value}</p>
              <p className="mt-1 text-xs text-ink-soft">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pipeline */}
      <section className="mt-12">
        <h2 className="font-display text-2xl font-extrabold text-navy">{t("How a predicted paper is born", "అంచనా ప్రశ్నపత్రం ఎలా తయారవుతుంది", "अनुमानित प्रश्नपत्र कैसे बनता है")}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pipeline(t).map((item) => (
            <div key={item.title} className="rounded-2xl border border-surface-border bg-white p-6 shadow-card">
              <p className="text-xs font-bold uppercase tracking-wider text-crimson">{item.step}</p>
              <h3 className="mt-2 font-display text-lg font-bold text-navy">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Roles */}
      <section className="mt-12 grid gap-4 sm:grid-cols-3">
        {[
          {
            role: t("Admin", "అడ్మిన్", "एडमिन"),
            text: t("Enter the exam name. The pipeline researches, extracts, processes, reviews and generates — with a live progress ledger.", "పరీక్ష పేరు ఇవ్వండి. పైప్‌లైన్ పరిశోధన, సంగ్రహణ, ప్రాసెసింగ్, సమీక్ష, తయారీ చేస్తుంది — ప్రత్యక్ష పురోగతి రికార్డుతో.", "परीक्षा का नाम दें। पाइपलाइन शोध, निष्कर्षण, प्रोसेसिंग, समीक्षा और निर्माण करती है — लाइव प्रगति के साथ।"),
            link: "/placement-portal/admin",
          },
          {
            role: t("Faculty", "అధ్యాపకులు", "शिक्षक"),
            text: t("See the pattern summary and collected previous-year questions. Edit, remove or add questions. Approve and publish.", "విధానం సారాంశం, సేకరించిన గత ప్రశ్నలు చూడండి. ప్రశ్నలను సవరించండి, తొలగించండి లేదా జోడించండి. ఆమోదించి ప్రచురించండి.", "पैटर्न सारांश और एकत्रित पिछले प्रश्न देखें। प्रश्न संपादित करें, हटाएँ या जोड़ें। स्वीकृत करके प्रकाशित करें।"),
            link: "/placement-portal/review",
          },
          {
            role: t("Student", "విద్యార్థి", "विद्यार्थी"),
            text: t("Take published papers in a locked, proctored environment with a timer. Review your score, percentile and weak topics.", "ప్రచురించిన పత్రాలను టైమర్‌తో లాక్ చేసిన, పర్యవేక్షిత వాతావరణంలో రాయండి. మీ స్కోరు, పర్సెంటైల్, బలహీన అంశాలు చూడండి.", "प्रकाशित प्रश्नपत्र टाइमर के साथ बंद, निगरानी वाले वातावरण में दें। अपने अंक, पर्सेंटाइल और कमज़ोर विषय देखें।"),
            link: "/placement-portal/exams",
          },
        ].map((item) => (
          <div key={item.role} className="rounded-2xl border border-surface-border bg-white p-6 shadow-card">
            <h3 className="font-display text-lg font-bold text-navy">{item.role}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{item.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
