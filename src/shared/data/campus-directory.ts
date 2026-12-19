import type { Lang } from "@/shared/bridge/shared";

type Localized = Record<Lang, string>;
type CampusSource = { title: string; url: string };
type CampusRecord = { title: Localized; answer: Localized; sources: readonly CampusSource[] };

const inThree = (en: string, te: string, hi: string): Localized => ({ en, te, hi });
const official = (title: string, path: string): CampusSource => ({
  title,
  url: "https://bvcits.edu.in" + path,
});

const contact = official("BVCITS contact directory", "/contact-us/");
const cseHead = official("CSE Head of Department", "/departments/computer-science-engineering/cse-hod/");
const placement = official("Placement office and committee", "/placements-cell/");
const training = official("Training and Placement Cell", "/placements-cell/training-and-placement-cell/");
const libraryServices = official("Central Library services", "/library/services/");
const grievance = official("BVCITS grievance forms", "/grievance/");

/** Public campus records checked on 19 December 2026. Dated figures and conflicting contacts retain their source and scope. */
export const campusDirectory = {
  institute: {
    title: inThree("About BVCITS", "BVCITS గురించి", "BVCITS के बारे में"),
    answer: inThree(
      "BVCITS stands for Bonam Venkata Chalamayya Institute of Technology and Science. It was established in 2002 in Batlapalem, Amalapuram. The college identifies itself as autonomous, AICTE approved, affiliated to JNTUK and accredited with NAAC Grade A. Its counselling code is BVTS.",
      "BVCITS పూర్తి పేరు బోనం వెంకట చలమయ్య ఇన్‌స్టిట్యూట్ ఆఫ్ టెక్నాలజీ అండ్ సైన్స్. ఇది 2002లో అమలాపురం సమీపంలోని బట్లపాలెంలో స్థాపించబడింది. కళాశాలకు స్వయంప్రతిపత్తి, AICTE ఆమోదం, JNTUK అనుబంధం, NAAC A గ్రేడ్ ఉన్నాయి. కౌన్సెలింగ్ కోడ్ BVTS.",
      "BVCITS का पूरा नाम बोनम वेंकट चलमैया इंस्टीट्यूट ऑफ टेक्नोलॉजी एंड साइंस है। इसकी स्थापना 2002 में अमलापुरम के बाटलापालेम में हुई। कॉलेज स्वायत्त है, AICTE से अनुमोदित है, JNTUK से संबद्ध है और इसे NAAC ग्रेड A मिला है। काउंसलिंग कोड BVTS है।"),
    sources: [official("BVCITS institutional profile", "/"), official("BVCITS HR handbook · page 8", "/wp-content/uploads/2023/07/HR-Policy.pdf#page=8")],
  },
  cseHead: {
    title: inThree("CSE Head of Department", "CSE విభాగాధిపతి", "CSE विभागाध्यक्ष"),
    answer: inThree(
      "The BVCITS Computer Science and Engineering department lists Dr. Katikireddy Srinivas as Professor and Head of Department. His doctorate is in Machine Learning.",
      "BVCITS కంప్యూటర్ సైన్స్ అండ్ ఇంజినీరింగ్ విభాగం డా. కటికిరెడ్డి శ్రీనివాస్‌ను ప్రొఫెసర్, విభాగాధిపతిగా పేర్కొంది. ఆయన మెషిన్ లెర్నింగ్‌లో పీహెచ్‌డీ చేశారు.",
      "BVCITS के कंप्यूटर साइंस और इंजीनियरिंग विभाग के अनुसार डॉ. कटिकिरेड्डी श्रीनिवास प्रोफेसर और विभागाध्यक्ष हैं। उन्होंने मशीन लर्निंग में पीएचडी की है।"),
    sources: [cseHead, official("CSE faculty list", "/departments/computer-science-engineering/faculty/")],
  },
  cseContact: {
    title: inThree("Contact the CSE HOD", "CSE విభాగాధిపతి సంప్రదింపు", "CSE विभागाध्यक्ष से संपर्क"),
    answer: inThree(
      "The college’s 2025 workshop brochure lists CSE HOD Dr. K. Srinivas at hodcse.bvts@bvcgroup.in and gives +91 96529 46668 as his workshop coordinator number. To arrange a departmental visit, confirm with the college office at +91 88562 35416.",
      "కళాశాల 2025 వర్క్‌షాప్ బ్రోచర్‌లో CSE విభాగాధిపతి డా. కె. శ్రీనివాస్ ఈమెయిల్ hodcse.bvts@bvcgroup.in, వర్క్‌షాప్ సమన్వయకర్త నంబర్ +91 96529 46668 అని ఉంది. విభాగాన్ని సందర్శించడానికి కళాశాల కార్యాలయం +91 88562 35416 వద్ద నిర్ధారించుకోండి.",
      "कॉलेज के 2025 कार्यशाला ब्रोशर में CSE विभागाध्यक्ष डॉ. के. श्रीनिवास का ईमेल hodcse.bvts@bvcgroup.in और कार्यशाला समन्वयक का नंबर +91 96529 46668 है। विभाग में मुलाकात के लिए कॉलेज कार्यालय +91 88562 35416 पर पुष्टि करें।"),
    sources: [official("2025 ATAL workshop brochure · page 1", "/wp-content/uploads/2025/02/ATAL-Brochure-Schedule-1.pdf#page=1"), contact],
  },
  cseFaculty: {
    title: inThree("CSE faculty directory", "CSE అధ్యాపకుల జాబితా", "CSE संकाय सूची"),
    answer: inThree(
      "The CSE faculty directory lists each instructor’s name, designation and available profile. It lists Dr. K. Vijay Kumar as Professor and Dr. V. Anuragh as Associate Professor.",
      "CSE అధ్యాపకుల జాబితాలో పేర్లు, హోదాలు, అందుబాటులో ఉన్న ప్రొఫైళ్లు ఉన్నాయి. డా. కె. విజయ్ కుమార్ ప్రొఫెసర్‌గా, డా. వి. అనురాగ్ అసోసియేట్ ప్రొఫెసర్‌గా నమోదయ్యారు.",
      "CSE संकाय सूची में शिक्षकों के नाम, पद और उपलब्ध प्रोफ़ाइल हैं। डॉ. के. विजय कुमार प्रोफेसर और डॉ. वी. अनुराग एसोसिएट प्रोफेसर के रूप में सूचीबद्ध हैं।"),
    sources: [official("CSE faculty list", "/departments/computer-science-engineering/faculty/")],
  },
  civilHead: {
    title: inThree("Civil Engineering HOD", "సివిల్ ఇంజినీరింగ్ విభాగాధిపతి", "सिविल इंजीनियरिंग विभागाध्यक्ष"),
    answer: inThree(
      "The Civil Engineering faculty directory lists Dr. Muddam Chandra Sekhar Madan as the Head of Department.",
      "సివిల్ ఇంజినీరింగ్ అధ్యాపకుల జాబితాలో డా. ముద్దం చంద్రశేఖర్ మదన్ విభాగాధిపతిగా ఉన్నారు.",
      "सिविल इंजीनियरिंग की संकाय सूची में डॉ. मुद्दम चंद्रशेखर मदन विभागाध्यक्ष के रूप में दर्ज हैं।"),
    sources: [official("Civil Engineering faculty profile", "/departments/civil-engineering/faculty-profile/")],
  },
  eceHead: {
    title: inThree("ECE department leadership", "ECE విభాగ నాయకత్వం", "ECE विभाग का नेतृत्व"),
    answer: inThree(
      "The college’s published BR23 ECE syllabus identifies Dr. T. S. S. Phani as Professor and Head of ECE. His faculty profile gives his full name as Siva Sankara Phani Tammireddy. Confirm his current availability with the college office.",
      "కళాశాల ప్రచురించిన BR23 ECE సిలబస్‌లో డా. టి. ఎస్. ఎస్. ఫణి ప్రొఫెసర్, ECE విభాగాధిపతిగా ఉన్నారు. అధ్యాపక ప్రొఫైల్‌లో పూర్తి పేరు శివ శంకర ఫణి తమ్మిరెడ్డి. ప్రస్తుత లభ్యత కోసం కళాశాల కార్యాలయాన్ని సంప్రదించండి.",
      "कॉलेज के प्रकाशित BR23 ECE पाठ्यक्रम में डॉ. टी. एस. एस. फणी को प्रोफेसर और ECE विभागाध्यक्ष बताया गया है। संकाय प्रोफ़ाइल में उनका पूरा नाम शिव शंकर फणी तम्मिरेड्डी है। उनकी उपलब्धता कॉलेज कार्यालय से पूछें।"),
    sources: [official("BR23 ECE syllabus · page 2", "/wp-content/uploads/2024/10/STLD-ECE-II-I-BR23-SYLLABUS.pdf#page=2"), official("ECE faculty profile · page 1", "/wp-content/uploads/2024/08/T-S-S-PHANI-1.pdf#page=1")],
  },
  eeeHead: {
    title: inThree("EEE department leadership", "EEE విభాగ నాయకత్వం", "EEE विभाग का नेतृत्व"),
    answer: inThree(
      "The EEE faculty roster and Board of Studies list Dr. B. Muthuvel as HOD. A separate HOD biography names Prof. A. N. V. J. Raja Gopal, so confirm the current office holder with BVCITS.",
      "EEE అధ్యాపకుల జాబితా, బోర్డ్ ఆఫ్ స్టడీస్‌లో డా. బి. ముత్తువేల్ విభాగాధిపతిగా ఉన్నారు. వేరొక HOD పరిచయ పేజీలో ప్రొఫెసర్ ఎ. ఎన్. వి. జె. రాజగోపాల్ పేరు ఉంది. ప్రస్తుత విభాగాధిపతిని BVCITSతో నిర్ధారించుకోండి.",
      "EEE की संकाय सूची और बोर्ड ऑफ स्टडीज़ में डॉ. बी. मुथुवेल विभागाध्यक्ष हैं। अलग HOD परिचय पेज पर प्रो. ए. एन. वी. जे. राजा गोपाल का नाम है। वर्तमान विभागाध्यक्ष की पुष्टि BVCITS से करें।"),
    sources: [
      official("EEE faculty roster", "/departments/electrical-electronics-engineering/faculty/"),
      official("EEE Board of Studies", "/departments/electrical-electronics-engineering/board-of-studies/"),
      official("EEE HOD biography", "/departments/electrical-electronics-engineering/eee-hod/"),
    ],
  },
  aiHead: {
    title: inThree("AI & DS and AI & ML leadership", "AI & DS, AI & ML విభాగ నాయకత్వం", "AI & DS और AI & ML विभाग का नेतृत्व"),
    answer: inThree(
      "The college’s CSE–AI & DS HOD page profiles Dr. Ravi Kishore Veluri and identifies him as Professor and Head of AIML & CAD. The AI & ML deep-learning syllabus also lists him in a joint HOD role. Confirm the current assignment or meeting availability with the department.",
      "కళాశాల CSE–AI & DS HOD పేజీ డా. రవి కిశోర్ వెలూరిని పరిచయం చేస్తూ AIML & CAD ప్రొఫెసర్, విభాగాధిపతిగా పేర్కొంది. AI & ML డీప్ లెర్నింగ్ సిలబస్‌లో కూడా సంయుక్త HOD బాధ్యతల్లో ఉన్నారు. తాజా బాధ్యతలు, సమావేశ వివరాలను విభాగంతో నిర్ధారించుకోండి.",
      "कॉलेज के CSE–AI & DS HOD पेज पर डॉ. रवि किशोर वेलुरी को AIML & CAD का प्रोफेसर और प्रमुख बताया गया है। AI & ML के डीप लर्निंग पाठ्यक्रम में भी उनकी संयुक्त विभागाध्यक्ष भूमिका है। वर्तमान जिम्मेदारी या मुलाकात के लिए विभाग से पुष्टि करें।"),
    sources: [official("AI & DS HOD profile", "/departments/ai-ds-new/hod/"), official("AI & ML deep-learning syllabus · page 1", "/wp-content/uploads/2026/01/Deep-Learning-lab.pdf#page=1")],
  },
  placementOfficer: {
    title: inThree("Training and Placement Officer", "శిక్షణ, ప్లేస్‌మెంట్ అధికారి", "प्रशिक्षण और प्लेसमेंट अधिकारी"),
    answer: inThree(
      "BVCITS lists A. P. V. D. L. Kumar as Training and Placement Officer. The Placements page lists +91 93481 37172. The college contact directory lists +91 84990 67423 for the same role. The Placements page also provides an email link.",
      "BVCITS శిక్షణ, ప్లేస్‌మెంట్ అధికారిగా A. P. V. D. L. కుమార్‌ను పేర్కొంది. ప్లేస్‌మెంట్స్ పేజీలో +91 93481 37172, కళాశాల సంప్రదింపు జాబితాలో +91 84990 67423 ఉన్నాయి. ఈమెయిల్ లింక్ ప్లేస్‌మెంట్స్ పేజీలో ఉంది.",
      "BVCITS ने ए. पी. वी. डी. एल. कुमार को प्रशिक्षण और प्लेसमेंट अधिकारी के रूप में सूचीबद्ध किया है। प्लेसमेंट पेज पर +91 93481 37172 और कॉलेज संपर्क सूची में +91 84990 67423 है। प्लेसमेंट पेज पर ईमेल लिंक भी है।"),
    sources: [placement, contact],
  },
  corporateRelations: {
    title: inThree("Corporate Relations", "కార్పొరేట్ సంబంధాలు", "कॉर्पोरेट संबंध"),
    answer: inThree(
      "The college lists Dr. M. Srinivasa Rao as Head of Corporate Relations and gives +91 93469 44089 for this role.",
      "కార్పొరేట్ సంబంధాల అధిపతిగా డా. ఎం. శ్రీనివాసరావును కళాశాల పేర్కొంది. సంప్రదింపు నంబర్ +91 93469 44089.",
      "कॉलेज डॉ. एम. श्रीनिवास राव को कॉर्पोरेट संबंध प्रमुख के रूप में सूचीबद्ध करता है। संपर्क नंबर +91 93469 44089 है।"),
    sources: [contact],
  },
  placementSupport: {
    title: inThree("Placement training and career guidance", "ప్లేస్‌మెంట్ శిక్షణ, కెరీర్ మార్గదర్శకత్వం", "प्लेसमेंट प्रशिक्षण और करियर मार्गदर्शन"),
    answer: inThree(
      "The Training and Placement Cell helps students prepare for recruitment through career guidance, campus drives, aptitude and soft-skills training, industry visits and sessions with industry speakers.",
      "శిక్షణ, ప్లేస్‌మెంట్ విభాగం కెరీర్ మార్గదర్శకత్వం, క్యాంపస్ నియామకాలు, ఆప్టిట్యూడ్, కమ్యూనికేషన్ నైపుణ్యాల శిక్షణ, పరిశ్రమ సందర్శనలు, నిపుణుల సదస్సులు నిర్వహిస్తుంది.",
      "प्रशिक्षण और प्लेसमेंट सेल करियर मार्गदर्शन, कैंपस भर्ती, एप्टीट्यूड और सॉफ्ट स्किल प्रशिक्षण, औद्योगिक भ्रमण और उद्योग विशेषज्ञों के सत्र आयोजित करता है।"),
    sources: [training, placement],
  },
  placement2024: {
    title: inThree("2024–25 campus recruitment report", "2024–25 క్యాంపస్ నియామక నివేదిక", "2024–25 कैंपस भर्ती रिपोर्ट"),
    answer: inThree(
      "The published 2024–25 campus drives report lists 321 students placed, a placement rate of 61.80%, and an average package of ₹3.29 LPA.",
      "2024–25 క్యాంపస్ నియామక నివేదికలో 321 మంది విద్యార్థులు ఉద్యోగాలు పొందారని, ప్లేస్‌మెంట్ రేటు 61.80%, సగటు ప్యాకేజీ ₹3.29 LPA అని ఉంది.",
      "2024–25 की प्रकाशित कैंपस भर्ती रिपोर्ट में 321 छात्रों का प्लेसमेंट, 61.80% प्लेसमेंट दर और ₹3.29 लाख वार्षिक औसत पैकेज दर्ज है।"),
    sources: [official("Campus recruitment statistics", "/placements-cell/campus-recruitment-statistics/")],
  },
  principal: {
    title: inThree("Principal’s office", "ప్రిన్సిపాల్ కార్యాలయం", "प्राचार्य कार्यालय"),
    answer: inThree(
      "BVCITS lists Dr. J. V. G. Rama Rao as Principal. The contact directory lists +91 93967 35489 and provides an email link.",
      "BVCITS ప్రిన్సిపాల్‌గా డా. జె. వి. జి. రామారావు ఉన్నట్లు కళాశాల తెలిపింది. సంప్రదింపు నంబర్ +91 93967 35489. ఈమెయిల్ లింక్ సంప్రదింపు పేజీలో ఉంది.",
      "BVCITS की संपर्क सूची में डॉ. जे. वी. जी. रामा राव प्राचार्य हैं। इसमें +91 93967 35489 और ईमेल लिंक दिया है।"),
    sources: [contact],
  },
  collegeOffice: {
    title: inThree("College office and hours", "కళాశాల కార్యాలయం, పని వేళలు", "कॉलेज कार्यालय और समय"),
    answer: inThree(
      "The college office lists +91 88562 35416. The general contact page shows hours of 9:00 AM to 4:30 PM, Monday through Saturday.",
      "కళాశాల కార్యాలయ నంబర్ +91 88562 35416. సంప్రదింపు పేజీ ప్రకారం సోమవారం నుంచి శనివారం వరకు ఉదయం 9:00 నుంచి సాయంత్రం 4:30 వరకు పని వేళలు.",
      "कॉलेज कार्यालय का नंबर +91 88562 35416 है। संपर्क पेज पर सोमवार से शनिवार, सुबह 9:00 से शाम 4:30 बजे तक का समय दिया है।"),
    sources: [contact],
  },
  admissionsContact: {
    title: inThree("Admissions office", "ప్రవేశాల విభాగం", "प्रवेश कार्यालय"),
    answer: inThree(
      "The admissions contact is J. V. Krishna Rao at +91 99854 22678. Use the official Admissions page for the application link and confirm current fees and requirements with the office.",
      "ప్రవేశాల కోసం జె. వి. కృష్ణారావును +91 99854 22678 వద్ద సంప్రదించండి. దరఖాస్తు లింక్ కోసం అధికారిక ప్రవేశాల పేజీ చూడండి. తాజా ఫీజులు, నిబంధనలను కార్యాలయంతో నిర్ధారించుకోండి.",
      "प्रवेश के लिए जे. वी. कृष्णा राव से +91 99854 22678 पर संपर्क करें। आवेदन लिंक के लिए आधिकारिक प्रवेश पेज देखें और मौजूदा शुल्क व आवश्यकताओं की पुष्टि कार्यालय से करें।"),
    sources: [contact, official("Admissions", "/admissions/")],
  },
  examOffice: {
    title: inThree("Examination Cell contacts", "పరీక్షల విభాగం సంప్రదింపు", "परीक्षा विभाग से संपर्क"),
    answer: inThree(
      "The examination contact page lists Prof. Ande N. V. J. Raja Gopal as Controller of Examinations, with +91 96767 53366 and +91 94921 12200. Confirm deadlines and individual cases with the Examination Cell.",
      "పరీక్షల సంప్రదింపు పేజీలో ప్రొఫెసర్ అందె ఎన్. వి. జె. రాజగోపాల్ పరీక్షల నియంత్రణాధికారిగా ఉన్నారు. నంబర్లు +91 96767 53366, +91 94921 12200. గడువులు, వ్యక్తిగత విషయాలను పరీక్షల విభాగంతో నిర్ధారించుకోండి.",
      "परीक्षा संपर्क पेज पर प्रो. आंदे एन. वी. जे. राजा गोपाल परीक्षा नियंत्रक हैं। नंबर +91 96767 53366 और +91 94921 12200 हैं। समय-सीमा और व्यक्तिगत मामलों की पुष्टि परीक्षा विभाग से करें।"),
    sources: [official("Examination Cell contact details", "/examinations/contact-us/")],
  },
  examResults: {
    title: inThree("Published exam results", "ప్రచురించిన పరీక్ష ఫలితాలు", "प्रकाशित परीक्षा परिणाम"),
    answer: inThree(
      "Use the official Autonomous Results page for published BVCITS autonomous exam results. The JNTUK Results page is separate. Use the page for your regulation and batch.",
      "BVCITS స్వయంప్రతిపత్తి పరీక్షల ఫలితాల కోసం అధికారిక Autonomous Results పేజీని చూడండి. JNTUK ఫలితాల పేజీ వేరు. మీ రెగ్యులేషన్, బ్యాచ్‌కు సరైన పేజీని ఉపయోగించండి.",
      "BVCITS की स्वायत्त परीक्षाओं के प्रकाशित परिणामों के लिए आधिकारिक Autonomous Results पेज देखें। JNTUK परिणामों का पेज अलग है। अपने नियम और बैच का पेज चुनें।"),
    sources: [official("Autonomous Results", "/examinations/autonomous/results/"), official("JNTUK Results", "/examinations/results/")],
  },
  libraryHours: {
    title: inThree("Central Library opening hours", "కేంద్ర గ్రంథాలయం పని వేళలు", "केंद्रीय पुस्तकालय का समय"),
    answer: inThree(
      "The Central Library lists 8:00 AM to 8:00 PM on working days and 9:30 AM to 12:30 PM on Sundays. It closes on gazetted holidays. The borrowing counter has different hours.",
      "కేంద్ర గ్రంథాలయం పని దినాల్లో ఉదయం 8:00 నుంచి రాత్రి 8:00 వరకు, ఆదివారాల్లో ఉదయం 9:30 నుంచి మధ్యాహ్నం 12:30 వరకు తెరిచి ఉంటుంది. ప్రభుత్వ సెలవుల్లో మూసివేస్తారు. పుస్తకాల జారీ కౌంటర్ వేళలు వేరు.",
      "केंद्रीय पुस्तकालय कार्यदिवसों पर सुबह 8:00 से रात 8:00 बजे और रविवार को सुबह 9:30 से दोपहर 12:30 बजे तक खुलता है। राजपत्रित छुट्टियों पर बंद रहता है। पुस्तक लेन-देन का समय अलग है।"),
    sources: [official("Central Library timings", "/library/library-timings/")],
  },
  libraryBorrowing: {
    title: inThree("Library borrowing and returns", "గ్రంథాలయ పుస్తకాలు తీసుకోవడం, తిరిగి ఇవ్వడం", "पुस्तकालय से किताबें लेना और लौटाना"),
    answer: inThree(
      "The library lists student loans of up to 4 books for 15 days. Issue and return hours are 9:00 AM to 5:00 PM, Monday through Saturday. Bring your identity card to the circulation desk.",
      "విద్యార్థులు 15 రోజుల వరకు గరిష్ఠంగా 4 పుస్తకాలు తీసుకోవచ్చు. సోమవారం నుంచి శనివారం వరకు ఉదయం 9:00 నుంచి సాయంత్రం 5:00 వరకు పుస్తకాలు జారీ, స్వీకరణ ఉంటాయి. గుర్తింపు కార్డును కౌంటర్‌కు తీసుకురండి.",
      "छात्र 15 दिनों के लिए अधिकतम 4 किताबें ले सकते हैं। किताबें लेने और लौटाने का समय सोमवार से शनिवार, सुबह 9:00 से शाम 5:00 बजे तक है। काउंटर पर पहचान पत्र लाएँ।"),
    sources: [libraryServices],
  },
  libraryResources: {
    title: inThree("Digital library and study resources", "డిజిటల్ గ్రంథాలయం, అధ్యయన వనరులు", "डिजिटल पुस्तकालय और अध्ययन संसाधन"),
    answer: inThree(
      "The Central Library provides an online catalogue, digital resources such as DELNET and the National Digital Library, previous question papers and spaces for reading and group discussion.",
      "కేంద్ర గ్రంథాలయంలో ఆన్‌లైన్ క్యాటలాగ్, DELNET, నేషనల్ డిజిటల్ లైబ్రరీ వనరులు, పాత ప్రశ్నపత్రాలు, చదువుకోసం మరియు బృంద చర్చల కోసం గదులు ఉన్నాయి.",
      "केंद्रीय पुस्तकालय ऑनलाइन कैटलॉग, DELNET और राष्ट्रीय डिजिटल पुस्तकालय जैसे संसाधन, पुराने प्रश्नपत्र तथा पढ़ने और समूह चर्चा के स्थान उपलब्ध कराता है।"),
    sources: [official("Central Library facilities", "/library/library-facilities/"), libraryServices],
  },
  librarian: {
    title: inThree("Chief Librarian", "ప్రధాన గ్రంథపాలకుడు", "मुख्य पुस्तकालयाध्यक्ष"),
    answer: inThree(
      "The Central Library lists Narni Y. V. Narayana as Chief Librarian and the college’s NPTEL Local Chapter contact.",
      "కేంద్ర గ్రంథాలయం నార్ని వై. వి. నారాయణను ప్రధాన గ్రంథపాలకుడిగా, కళాశాల NPTEL స్థానిక విభాగ సంప్రదింపు వ్యక్తిగా పేర్కొంది.",
      "केंद्रीय पुस्तकालय नार्नी वाई. वी. नारायण को मुख्य पुस्तकालयाध्यक्ष और कॉलेज के NPTEL स्थानीय अध्याय के संपर्क व्यक्ति के रूप में सूचीबद्ध करता है।"),
    sources: [official("Chief Librarian and NPTEL contact", "/library/about-librarian/")],
  },
  grievance: {
    title: inThree("Student and parent grievances", "విద్యార్థులు, తల్లిదండ్రుల ఫిర్యాదులు", "छात्रों और अभिभावकों की शिकायतें"),
    answer: inThree(
      "Open the college’s online Grievance page and choose the form for students, faculty, staff, parents or the public. Enter case details in the official form.",
      "కళాశాల ఆన్‌లైన్ ఫిర్యాదుల పేజీని తెరిచి విద్యార్థులు, అధ్యాపకులు, సిబ్బంది, తల్లిదండ్రులు లేదా ప్రజలకు సంబంధించిన ఫారాన్ని ఎంచుకోండి. వివరాలను అధికారిక ఫారంలో నమోదు చేయండి.",
      "कॉलेज का ऑनलाइन शिकायत पेज खोलें और छात्र, शिक्षक, कर्मचारी, अभिभावक या आम जनता के लिए दिया गया फ़ॉर्म चुनें। मामले की जानकारी आधिकारिक फ़ॉर्म में भरें।"),
    sources: [grievance],
  },
  infrastructure: {
    title: inThree("Hostel and transport facilities", "హాస్టల్, రవాణా సౌకర్యాలు", "छात्रावास और परिवहन सुविधाएँ"),
    answer: inThree(
      "The college infrastructure report lists separate hostels with capacities of 150 each and a fleet of 45 buses. Confirm current vacancies and bus schedules with the college.",
      "కళాశాల మౌలిక వసతుల నివేదిక ప్రకారం వేర్వేరు హాస్టళ్లలో ఒక్కోదానిలో 150 మంది సామర్థ్యం ఉంది. నివేదిక 45 బస్సులను పేర్కొంది. ప్రస్తుత ఖాళీలు, బస్సు వేళలను కళాశాలతో నిర్ధారించుకోండి.",
      "कॉलेज की बुनियादी ढाँचा रिपोर्ट में अलग-अलग छात्रावासों में 150-150 की क्षमता और 45 बसें दर्ज हैं। मौजूदा खाली जगह और बस समय की पुष्टि कॉलेज से करें।"),
    sources: [official("Infrastructure report · page 2", "/wp-content/uploads/2025/11/Infrastructure-Data.pdf#page=2")],
  },
} satisfies Record<string, CampusRecord>;

export type CampusRecordId = keyof typeof campusDirectory;
