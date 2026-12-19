"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { TOPIC_FIELDS, type OpportunityPreferences } from "@/backend/opportunities/preferences";
import { WORK_MODES, type OpportunityKind } from "@/shared/opportunities/types";
import { type Lang, tri } from "@/shared/bridge/shared";
import { savePreferences } from "./actions";
import { topicLabel } from "./labels";

function TagField({ field, initial, lang, onChange }: {
  field: typeof TOPIC_FIELDS[number];
  initial: string[];
  lang: Lang;
  onChange: () => void;
}) {
  const [tags, setTags] = useState(initial);
  const [draft, setDraft] = useState("");
  const { key, limit, hint } = field;
  const label = topicLabel(field, lang);
  const values = [...tags, ...draft.split(",").map(value => value.trim()).filter(Boolean)];

  function add() {
    const unique = new Map<string, string>();
    for (const value of values) unique.set(value.toLowerCase(), value);
    setTags([...unique.values()]);
    setDraft("");
    onChange();
  }

  return (
    <div>
      <label htmlFor={key} className="mb-1.5 flex justify-between gap-3 text-sm font-semibold text-ink">
        {label}
        <span className="text-xs font-normal text-ink-muted">{tags.length} / {limit}</span>
      </label>
      <input type="hidden" name={key} value={values.join(",")} />
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-border p-2 focus-within:border-ink">
        {tags.map((tag, index) => (
          <button
            key={tag}
            type="button"
            className="inline-flex max-w-full items-center gap-2 rounded-md bg-amber-50 px-2.5 py-1.5 text-sm text-amber-950 hover:bg-amber-100"
            aria-label={tri(lang, `Remove ${tag} from ${label}`, `${label} నుండి ${tag} తొలగించండి`, `${label} से ${tag} हटाएँ`)}
            onClick={() => {
              setTags(tags.filter((_, i) => i !== index));
              onChange();
            }}
          >
            <span className="break-all">{tag}</span><span aria-hidden="true">×</span>
          </button>
        ))}
        <input
          id={key}
          value={draft}
          placeholder={tags.length ? tri(lang, "Add more…", "మరిన్ని చేర్చండి…", "और जोड़ें…")
            : tri(lang, hint, "ఉదా. " + hint, "जैसे " + hint)}
          className="min-w-0 flex-[1_1_10rem] px-1 py-1.5 text-sm outline-none"
          onChange={event => { setDraft(event.target.value); onChange(); }}
          onKeyDown={event => {
            if (!event.nativeEvent.isComposing && (event.key === "Enter" || event.key === ",")) {
              event.preventDefault();
              add();
            }
          }}
        />
        <button type="button" onClick={add} disabled={!draft.trim()}
          className="rounded-md px-2 py-1.5 text-sm font-semibold hover:bg-amber-50 disabled:opacity-40">
          + {tri(lang, "Add", "చేర్చండి", "जोड़ें")}
        </button>
      </div>
    </div>
  );
}

export function PreferenceForm({ initial, lang, kinds }: {
  initial: OpportunityPreferences;
  lang: Lang;
  kinds: { value: OpportunityKind; label: string }[];
}) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const modes = {
    remote: t("Remote", "ఇంటి నుంచి", "घर से"),
    hybrid: t("Hybrid", "హైబ్రిడ్", "हाइब्रिड"),
    onsite: t("On-site", "కార్యాలయంలో", "कार्यालय में"),
  };
  const [result, action, pending] = useActionState(savePreferences, { error: null, ok: false });
  const [edited, setEdited] = useState(false);
  const [choices, setChoices] = useState({ workModes: initial.workModes, preferredKinds: initial.preferredKinds });

  return (
    <form id="preferences" action={action} onSubmit={() => setEdited(false)}
      className="scroll-mt-24 space-y-5 rounded-xl border border-surface-border bg-white p-5 shadow-card sm:p-6">
      <div>
        <h2 className="text-lg font-bold text-navy">{t("Skills and interests", "నైపుణ్యాలు మరియు ఆసక్తులు", "कौशल और रुचियाँ")}</h2>
        <p className="mt-1 text-sm text-ink-muted">
          {t("These details help rank your opportunities. Press Enter or separate entries with commas.",
            "ఈ వివరాలతో మీకు సరిపోయే అవకాశాలను ముందుగా చూపిస్తాం. ప్రతి అంశం తర్వాత Enter నొక్కండి లేదా కామాతో వేరు చేయండి.",
            "इन विवरणों की मदद से आपके लिए उपयुक्त अवसर पहले दिखते हैं। हर प्रविष्टि के बाद Enter दबाएँ या कॉमा लगाएँ।")}
        </p>
      </div>
      <fieldset disabled={pending} className="min-w-0 space-y-5">
        {TOPIC_FIELDS.map(field => (
          <TagField key={field.key + JSON.stringify(initial[field.key])} field={field} lang={lang} initial={initial[field.key]} onChange={() => setEdited(true)} />
        ))}
        <div className="border-t border-surface-border pt-4">
          <h3 className="font-semibold text-navy">{t("Opportunity preferences", "అవకాశాల ప్రాధాన్యతలు", "अवसरों की प्राथमिकताएँ")}</h3>
          <p className="mt-1 text-sm text-ink-muted">{t("Select all that apply. Leave a group empty for any option.",
            "మీకు నచ్చినవన్నీ ఎంచుకోండి. అన్ని ఎంపికలూ సరిపోతే ఆ భాగాన్ని ఖాళీగా ఉంచండి.",
            "अपनी पसंद के सभी विकल्प चुनें। कोई भी विकल्प चले तो उस समूह को खाली छोड़ दें।")}</p>
        </div>
        {([
          { key: "workModes", label: t("Work arrangement", "పని విధానం", "काम करने का तरीका"), options: WORK_MODES.map(value => ({ value, label: modes[value] })) },
          { key: "preferredKinds", label: t("Opportunity types", "అవకాశాల రకాలు", "अवसरों के प्रकार"), options: kinds },
        ] as const).map(group => (
          <fieldset key={group.key}>
            <legend className="mb-2 text-sm font-semibold text-ink">{group.label}</legend>
            <div className="flex flex-wrap gap-2">
              {group.options.map(({ value, label }) => (
                <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-surface-border px-3 py-2 text-sm has-[:checked]:border-amber-400 has-[:checked]:bg-amber-50">
                  <input type="checkbox" name={group.key} value={value} checked={choices[group.key].includes(value)}
                    onChange={event => {
                      const current = choices[group.key];
                      const updated = event.target.checked ? [...current, value] : current.filter(v => v !== value);
                      setChoices({ ...choices, [group.key]: updated });
                      setEdited(true);
                    }} className="accent-ink" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">
          {pending ? t("Saving…", "సేవ్ అవుతోంది…", "सहेज रहे हैं…")
            : t("Save preferences", "ప్రాధాన్యతలు సేవ్ చేయండి", "प्राथमिकताएँ सहेजें")}
        </button>
        <Link href="/dashboard/matches" className="text-sm font-semibold underline underline-offset-4">
          {t("View matches", "సరిపోయే అవకాశాలను చూడండి", "उपयुक्त अवसर देखें")} →
        </Link>
      </div>
      {result.error && !pending && <p role="alert" className="text-sm text-red-700">{result.error}</p>}
      {result.ok && !edited && !pending && <p role="status" className="text-sm text-green-700">
        {t("Saved. Your opportunity matches are updated.", "సేవ్ అయింది. మీకు సరిపోయే అవకాశాల జాబితా నవీకరించాం.", "प्राथमिकताएँ सहेजी गईं। आपके उपयुक्त अवसरों की सूची अपडेट हो गई है।")}
      </p>}
    </form>
  );
}
