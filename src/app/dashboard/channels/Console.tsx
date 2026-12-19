"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { tri, type Lang } from "@/lib/bridge/shared";
import { Listen } from "@/components/bridge/Listen";

export function Console({lang}: {lang: Lang}) {
  const t = (en:string,te:string,hi:string) => tri(lang,en,te,hi);
  const router = useRouter();
  const [busy,setBusy] = useState(false);
  const [reply,setReply] = useState("");
  const [status,setStatus] = useState("");
  async function run(action:"tick"|"preview"|"testmail", query?:string) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    setReply("");
    try {
      const response = await fetch("/api/bridge/ops",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,query}),
      });
      if (response.status === 429) return setStatus(t("Try again in a minute.","నిమిషం తరువాత ప్రయత్నించండి.","एक मिनट बाद फिर प्रयास करें।"));
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (action === "preview") setReply(data.reply);
      else if (action === "testmail") {
        setStatus(t("Test email sent to your account's address. It may take a minute to arrive.",
          "పరీక్ష ఈమెయిల్ మీ ఖాతా చిరునామాకు పంపబడింది. చేరడానికి ఒక నిమిషం పట్టవచ్చు.",
          "परीक्षण ईमेल आपके खाते के पते पर भेजा गया। पहुँचने में एक मिनट लग सकता है।"));
        router.refresh();
      } else {
        setStatus(t("Queue checked","క్యూ తనిఖీ పూర్తయింది","कतार की जाँच पूरी हुई") + " · " + data.published + " " +
          t("published","ప్రచురించబడ్డాయి","प्रकाशित") + " · " + data.alerts + " " + t("alerts","హెచ్చరికలు","अलर्ट") +
          " · " + (data.mailed ?? 0) + " " + t("emails sent","ఈమెయిళ్లు పంపబడ్డాయి","ईमेल भेजे गए"));
        router.refresh();
      }
    } catch {
      setStatus(t("Check the input and service availability, then retry.","వివరాలు, సేవ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.","जानकारी और सेवा जाँचकर फिर प्रयास करें।"));
    } finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card">
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn-primary" disabled={busy} onClick={()=>void run("tick")}>
        {t("Run due tasks","సమయం వచ్చిన పనులు అమలు చేయండి","नियत कार्य चलाएँ")}
      </button>
      <button type="button" className="rounded-lg border border-stone-400 px-4 py-2 font-semibold" disabled={busy} onClick={()=>void run("testmail")}>
        {t("Send test email","పరీక్ష ఈమెయిల్ పంపండి","परीक्षण ईमेल भेजें")}
      </button>
    </div>
    <form className="space-y-3 border-t border-surface-border pt-4" onSubmit={event=>{
      event.preventDefault();
      void run("preview",String(new FormData(event.currentTarget).get("query")).trim());
    }}>
      <label className="block font-bold" htmlFor="bot-query">{t("Test the Telegram bot here","ఇక్కడ టెలిగ్రామ్ బాట్‌ను పరీక్షించండి","यहाँ टेलीग्राम बॉट जाँचें")}</label>
      <p className="text-sm text-ink-soft">{t("Preview only. No message leaves this page.","పరీక్ష మాత్రమే. సందేశం పంపబడదు.","सिर्फ़ पूर्वावलोकन। कोई संदेश नहीं भेजा जाएगा।")}</p>
      <div className="flex flex-wrap gap-2">
        <input id="bot-query" name="query" required maxLength={400} className="basis-72 grow rounded-lg border border-stone-400 p-3"
          defaultValue={t("What is the B.Tech fee?","బీటెక్ ఫీజు ఎంత?","बीटेक की फीस कितनी है?")} />
        <button className="rounded-lg border border-stone-400 px-4 py-2 font-semibold" disabled={busy}>
          {t("Preview reply","జవాబు చూడండి","उत्तर देखें")}
        </button>
      </div>
    </form>
    <div role="status" className="space-y-3 whitespace-pre-line">
      {busy ? t("Working…","అమలవుతోంది…","कार्य जारी है…") : status || reply}
      {reply && <div><Listen lang={lang} text={reply.split("\n")[0]} /></div>}
    </div>
  </section>;
}
