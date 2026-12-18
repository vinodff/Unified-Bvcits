import { useEffect, useRef, useState } from "react";
import { CalendarPlus, Check, Square, Volume2 } from "lucide-react";
import type { runPreview } from "@/backend/bridge/tools/run";
import { reminder, type Language, type reviewResume } from "@/shared/bridge/tools/model";
import { labels } from "./labels";
import styles from "./tools.module.css";

type Review = ReturnType<typeof reviewResume>;
export type Result = NonNullable<Awaited<ReturnType<typeof runPreview>>> | ({ agent: "resume" } & Review);

function ReadAloud({ text, lang, voiceLang = lang }: { text: string; lang: Language; voiceLang?: Language }) {
  const ui = labels(lang);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  function stop() {
    if (!current.current) return;
    current.current.onend = current.current.onerror = null;
    current.current = null;
    window.speechSynthesis.cancel();
  }

  useEffect(() => stop, []);

  function toggle() {
    if (playing) {
      stop();
      setPlaying(false);
      return;
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setFailed(true);
      return;
    }
    const voice = new SpeechSynthesisUtterance(text);
    voice.lang = `${voiceLang}-IN`;
    voice.onend = () => { setPlaying(false); current.current = null; };
    voice.onerror = () => { setPlaying(false); setFailed(true); current.current = null; };
    current.current = voice;
    setPlaying(true);
    window.speechSynthesis.speak(voice);
  }

  if (failed) return <span role="status" className={styles.note}>{ui.noSpeech}</span>;
  return (
    <button className={styles.link} type="button" onClick={toggle}>
      {playing ? <Square size={15} /> : <Volume2 size={16} />} {playing ? ui.stop : ui.speech}
    </button>
  );
}

function advice(review: Review, lang: Language) {
  const { t } = labels(lang);
  const gap = review.missingSkills.slice(0, 2).join(", ");
  const tips = [];
  if (gap) tips.push(t(
    `If you have used ${gap}, describe where in a project bullet. Otherwise try a small project first.`,
    `${gap} వాడితే ఏ ప్రాజెక్టులో ఎలా వాడారో రాయండి. లేదంటే ముందు చిన్న ప్రాజెక్టు చేయండి.`,
    `अगर आपने ${gap} का इस्तेमाल किया है तो प्रोजेक्ट में उसका उदाहरण दें। नहीं तो पहले छोटा प्रोजेक्ट करें।`,
  ));
  if (!review.project) tips.push(t(
    "Add a Projects section with a title, the tools you used and one result.",
    "ప్రాజెక్టు పేరు, వాడిన సాధనాలు, ఫలితం రాయండి.",
    "प्रोजेक्ट का नाम, इस्तेमाल किए गए टूल और एक नतीजा जोड़ें।",
  ));
  else if (review.subScores.impactLanguage < 90) tips.push(t(
    `For “${review.project}”, add a measured result such as people served or time saved.`,
    `“${review.project}” వల్ల ఉపయోగపడిన వారి సంఖ్య లేదా ఆదా అయిన సమయం రాయండి.`,
    `“${review.project}” में लाभ पाने वालों की संख्या या बचा हुआ समय लिखें।`,
  ));
  if (!review.hasEmail) tips.push(t(
    "Put a contact email near your name.", "మీ పేరు పక్కన ఈమెయిల్ రాయండి.", "नाम के पास ईमेल पता लिखें।",
  ));
  if (!review.hasEducation) tips.push(t(
    "Add your degree and graduation year under Education.", "విద్య వివరాల్లో డిగ్రీ, పూర్తయ్యే సంవత్సరం రాయండి.", "शिक्षा में डिग्री और स्नातक वर्ष जोड़ें।",
  ));
  const skill = review.matchedSkills[0] ?? "";
  tips.push(
    review.hasSummary
      ? t("Move the project most relevant to the role above unrelated work.", "ఉద్యోగానికి దగ్గరైన ప్రాజెక్టు మొదట పెట్టండి.", "नौकरी से जुड़ा प्रोजेक्ट पहले रखें।")
      : t("Start with a two-line summary naming the role and your strongest skill.", "రెండు వాక్యాల్లో మీ లక్ష్యం, ప్రధాన నైపుణ్యం రాయండి.", "दो पंक्तियों में पद और अपना सबसे मजबूत कौशल लिखें।"),
    t(`Link to a working ${skill} project or repository.`, `${skill} ప్రాజెక్టు లింకు జోడించండి.`, `${skill} प्रोजेक्ट का लिंक जोड़ें।`),
    t("Verify every date and metric against your project records.", "తేదీలు, గణాంకాలు సరిచూడండి.", "हर तारीख और आँकड़े की जाँच करें।"),
  );
  return tips.slice(0, 3);
}

function Practice({ questions, lang }: { questions: Extract<Result, { agent: "exams" }>["questions"]; lang: Language }) {
  const ui = labels(lang);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const question = questions[index];
  const choice = answers[index];
  const complete = answers.length === questions.length;
  const score = answers.filter((value, i) => value === questions[i].answer).length;
  const summary = `${ui.done} ${score} / ${questions.length}`;
  const feedback = choice === question.answer ? ui.right : `${ui.answer} · ${question.options[question.answer]}`;

  return (
    <>
      <div className={styles.bar}>
        <strong>{index + 1} / {questions.length} · {question.topic}</strong>
        <ReadAloud key={answers.length + "-" + index} lang={lang} voiceLang={choice === undefined ? "en" : lang}
          text={choice === undefined ? [question.questionText, ...question.options].join(". ") : feedback + (complete ? ". " + summary : "")} />
      </div>
      <p lang="en" aria-live="polite">{question.questionText}</p>
      <div className={styles.choices}>
        {question.options.map((option, i) => (
          <button key={i} type="button" disabled={choice !== undefined}
            data-tone={choice === undefined ? undefined : i === question.answer ? "pass" : i === choice ? "miss" : undefined}
            onClick={() => setAnswers([...answers, i])}>
            <strong>{String.fromCharCode(65 + i)}</strong> {option}
            {choice !== undefined && i === question.answer && <Check size={16} />}
          </button>
        ))}
      </div>
      {choice !== undefined && (
        <div role="status">
          <strong>{feedback}</strong>
          <p className={styles.note} lang="en">{question.explanation}</p>
          {complete ? <p className={styles.score}>{summary}</p> :
            <button type="button" className={styles.link} onClick={() => setIndex(index + 1)}>{ui.next} →</button>}
        </div>
      )}
    </>
  );
}

export function Results({ result, lang, onReview }: { result: Result; lang: Language; onReview?: (job: string) => void }) {
  const ui = labels(lang);
  const header = (title: string, detail: string) => (
    <div className={styles.bar}>
      <strong>{title}</strong>
      <ReadAloud text={`${title}. ${detail}`} lang={lang} />
    </div>
  );
  switch (result.agent) {
    case "exams":
      return <Practice questions={result.questions} lang={lang} />;
    case "resume": {
      const tips = advice(result, lang);
      return <>
        {header(ui.score, `${result.overall} / 100. ${tips.join(" ")}`)}
        <div className={styles.bar}>
          <span className={styles.score}>{result.overall}<small> / 100</small></span>
          <progress value={result.overall} max={100} aria-label={ui.score} />
        </div>
        <strong>{ui.improve}</strong>
        <ol className={styles.steps}>{tips.map((tip) => <li key={tip}>{tip}</li>)}</ol>
      </>;
    }
    case "opportunities":
      return <>
        {header(ui.matches, result.matches.map((item) => item.title).join(". "))}
        <p className={styles.note}>{ui.ranking} {ui.alarms}</p>
        <ol>
          {result.matches.map((item, index) => (
            <li className={styles.row} key={item.id}>
              <span className={styles.number}>{index + 1}</span>
              <div>
                <strong>{item.title}</strong>
                <p className={styles.note}>{item.source} · {new Date(item.deadline).toLocaleDateString(`${lang}-IN`, { day: "numeric", month: "short", timeZone: "UTC" })}</p>
                <p className={styles.reason}>{[item.department, ...item.skills].filter(Boolean).join(" · ") ||
                  ui.t("Ranked by deadline and type", "గడువు, రకం ఆధారంగా", "तारीख और प्रकार के आधार पर")}</p>
                {onReview && <button className={styles.link} type="button" onClick={() => onReview(item.job)}>
                  {ui.t("Check resume fit", "రెజ్యూమే సరిపోతుందో చూడు", "रेज़्यूमे का मिलान करें")} →
                </button>}
              </div>
              <span className={styles.points}>{item.points}/100</span>
              <a className={styles.icon} download={`sample-${item.id}.ics`}
                href={`data:text/calendar;charset=utf-8,${encodeURIComponent(reminder(item, new Date()))}`}
                aria-label={`${ui.alarm} · ${item.title}`} title={ui.alarm}><CalendarPlus size={18} /></a>
            </li>
          ))}
        </ol>
      </>;
    case "blog":
      return <>
        {header(ui.outline, [result.title, ...result.sections.map((section) => section.heading)].join(". "))}
        <strong>{result.title}</strong>
        {result.sections.map((section) => (
          <details className={styles.section} key={section.heading} lang="en">
            <summary>{section.heading} · {section.targetWords} words</summary>
            <p className={styles.note}>{section.brief}</p>
          </details>
        ))}
        <div className={styles.links}>{result.links.map((link) => (
          <a className={styles.link} key={link.href} href={link.href}>{link.label} →</a>
        ))}</div>
      </>;
    case "marketing": {
      const ideas = {
        linkedin: ui.t(
          "Explain what students will learn. Tag the organisers and link to the event page.",
          "విద్యార్థులు నేర్చుకునేది వివరించండి. నిర్వాహకులను ట్యాగ్ చేసి ఈవెంట్ లింకు జోడించండి.",
          "बताएँ कि छात्र क्या सीखेंगे। आयोजकों को टैग करें और कार्यक्रम का लिंक जोड़ें।",
        ),
        instagram: ui.t(
          "Use a photo you have permission to share. Add the event title and a registration link.",
          "అనుమతి ఉన్న ఫోటోతో పాటు ఈవెంట్ పేరు, నమోదు లింకు చేర్చండి.",
          "अनुमति वाली तस्वीर लगाएँ। कार्यक्रम का नाम और पंजीकरण लिंक जोड़ें।",
        ),
        whatsapp: [result.title, result.when, ui.t(
          "Ask the organiser for registration details.",
          "నమోదు వివరాలకు నిర్వాహకులను అడగండి.",
          "पंजीकरण की जानकारी के लिए आयोजक से पूछें।",
        )].filter(Boolean).join(" · "),
      };
      return <>
        {header(ui.plan, [result.title, result.when, ...result.missing].join(". "))}
        <div>
          <strong>{result.title}</strong>
          <p className={styles.note}>{result.when}</p>
        </div>
        {result.missing.length > 0 && <p>{ui.clarify} · {result.missing.join(" ")}</p>}
        {result.channels.map((channel) => (
          <div key={channel.name} className={styles.bar}>
            <div>
              <strong>{{ instagram: "Instagram", linkedin: "LinkedIn", whatsapp: "WhatsApp" }[channel.name]}</strong>
              <p className={styles.note}>{ideas[channel.name]}</p>
            </div>
            <span className={styles.points}>{channel.time} IST</span>
          </div>
        ))}
      </>;
    }
  }
}
