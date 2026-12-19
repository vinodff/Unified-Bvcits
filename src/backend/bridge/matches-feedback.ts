import { checkAts } from "../../shared/resume/ats";
import { bulletStrength } from "../../shared/resume/bullets";
import type { ResumeSections } from "../../shared/resume/types";
import { tri, type Lang } from "../../shared/bridge/shared";

export const sampleResume = `Ananya K
ananya@example.com
SUMMARY
Computer science student looking for a web development internship.
EDUCATION
B.Tech in Computer Science, Sample Institute, 2024 - 2028
SKILLS
React, JavaScript, CSS, Python
PROJECTS
Campus Noticeboard
- Worked on displaying events for student clubs.
- Built a React form to collect feedback from 45 students.`;

// A reproducible editing checklist. Only the score and advice go to the client
// when reviewing a saved résumé. Contact details and bullets stay server-side.
export function resumeFeedback(sections: ResumeSections, lang: Lang) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const entries = [...sections.experience, ...sections.projects];
  const bullets = entries.flatMap(entry => entry.bullets).map(b => b.trim()).filter(Boolean);
  const structure = checkAts(sections).score;
  const impact = bullets.length ? Math.round(bullets.reduce((sum, b) => sum + bulletStrength(b), 0) / bullets.length) : 0;
  const score = Math.round(0.7 * structure + 0.3 * impact);
  const suggestions: string[] = [];
  if (!entries.length) suggestions.push(t(
    "Add a Projects section. Name one project, the tool you used and what you delivered.",
    "Projects విభాగంలో ఒక ప్రాజెక్టు పేరు, ఉపయోగించిన సాధనం, ఫలితం రాయండి.",
    "Projects में एक प्रोजेक्ट का नाम, इस्तेमाल किया गया टूल और परिणाम लिखें।"));
  if (!sections.contact.email.trim()) suggestions.push(t(
    "Put a working email address under your name so recruiters can reach you.",
    "మీ పేరు కింద మీరు వాడే ఈమెయిల్ చిరునామా చేర్చండి.",
    "अपने नाम के नीचे सक्रिय ईमेल पता दें ताकि भर्तीकर्ता आपसे संपर्क कर सकें।"));
  if (!sections.skills.length) suggestions.push(t(
    "List three tools you have used under Skills. Mention one in a project bullet.",
    "Skills కింద మీరు వాడిన మూడు సాధనాలు రాసి, ఒకటి ప్రాజెక్టులో ఎలా వాడారో చెప్పండి.",
    "Skills में इस्तेमाल किए हुए तीन टूल लिखें। एक का उपयोग प्रोजेक्ट में समझाएँ।"));
  if (entries.some(entry => !entry.bullets.some(b => b.trim()))) suggestions.push(t(
    "A project or role has no details. Add a bullet explaining your contribution and its result.",
    "వివరాలు లేని ప్రాజెక్టు లేదా ఉద్యోగానికి మీ పని, దాని ఫలితాన్ని చేర్చండి.",
    "किसी प्रोजेक्ट या भूमिका में विवरण नहीं है। अपना योगदान और नतीजा एक बिंदु में जोड़ें।"));
  const noMetric = bullets.findIndex(b => !/\d/.test(b)) + 1;
  if (noMetric) suggestions.push(t(
    `In work or project bullet ${noMetric}, add a verifiable number such as users served or time saved.`,
    `పని లేదా ప్రాజెక్టు అంశం ${noMetric}లో వినియోగదారుల సంఖ్య లేదా ఆదా చేసిన సమయం వంటి నిజమైన కొలత చేర్చండి.`,
    `काम या प्रोजेक्ट के बिंदु ${noMetric} में उपयोगकर्ता संख्या या बचाए गए समय जैसा प्रमाणित आँकड़ा जोड़ें।`));
  const weak = bullets.findIndex(b => bulletStrength(b) < 60 || bulletStrength(b) === 70) + 1;
  if (weak) suggestions.push(t(
    `Start bullet ${weak} with an action like “Built” or “Led” and explain what changed.`,
    `అంశం ${weak}ను “Built” లేదా “Led” వంటి క్రియతో ప్రారంభించి మార్పు వివరించండి.`,
    `बिंदु ${weak} को “Built” या “Led” जैसी क्रिया से शुरू कर बदलाव बताएँ।`));
  if (!sections.education.length) suggestions.push(t(
    "Add your degree, institution and expected graduation year under Education.",
    "Education కింద డిగ్రీ, కళాశాల, పూర్తయ్యే సంవత్సరం రాయండి.",
    "Education में डिग्री, संस्थान और पढ़ाई पूरी होने का वर्ष लिखें।"));
  if (sections.summary.trim().length < 40) suggestions.push(t(
    "Use a two-line Summary to name your target role and one project that supports it.",
    "Summaryలో లక్ష్య ఉద్యోగం, దానికి సంబంధించిన ఒక ప్రాజెక్టు రెండు పంక్తుల్లో రాయండి.",
    "दो पंक्तियों की Summary में अपनी लक्षित भूमिका और उससे जुड़ा एक प्रोजेक्ट लिखें।"));
  if (!sections.contact.phone.trim()) suggestions.push(t(
    "If you accept calls, add a phone number with the country code beside your email.",
    "కాల్‌లు స్వీకరిస్తే ఈమెయిల్ పక్కన దేశ కోడ్‌తో ఫోన్ నంబర్ చేర్చండి.",
    "यदि आप कॉल लेते हैं तो ईमेल के पास देश कोड सहित फ़ोन नंबर जोड़ें।"));
  if (bullets.some(b => b.length > 220)) suggestions.push(t(
    "Split bullets over 220 characters into separate points for action and result.",
    "220 అక్షరాలు దాటిన అంశాల్లో చర్య, ఫలితం విడిగా రాయండి.",
    "220 अक्षरों से बड़े बिंदुओं में काम और परिणाम अलग लिखें।"));
  suggestions.push(
    t("Move the achievement most relevant to your target role to the first bullet.",
      "లక్ష్య ఉద్యోగానికి అత్యంత సంబంధం ఉన్న విజయాన్ని మొదట రాయండి.",
      "लक्षित भूमिका से सबसे जुड़ी उपलब्धि पहले बिंदु में रखें।"),
    t("Link your strongest project to a working demo or a public code sample.",
      "ఉత్తమ ప్రాజెక్టుకు పనిచేసే డెమో లేదా పబ్లిక్ కోడ్ లింక్ చేర్చండి.",
      "अपने सबसे अच्छे प्रोजेक्ट में डेमो या सार्वजनिक कोड की लिंक दें।"),
    t("For each result, include the baseline or time period so readers can judge its scale.",
      "ప్రతి ఫలితం అర్థమయ్యేలా మునుపటి స్థాయి లేదా కాలవ్యవధి రాయండి.",
      "हर परिणाम के साथ शुरुआती मान या अवधि लिखें ताकि उसका असर स्पष्ट हो।"),
  );
  return { score, structure, impact, suggestions: suggestions.slice(0, 3) };
}
