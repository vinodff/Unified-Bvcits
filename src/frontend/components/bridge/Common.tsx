"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronDown, Globe2 } from "lucide-react";
import { agents, type Agent, type Lang } from "@/shared/bridge/catalog";
import { names, descriptions, ui } from "./copy";
import css from "./bridge.module.css";

export function useLanguage() {
  const [lang, set] = useState<Lang>("en");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("campusbridge.lang");
      if (saved === "hi" || saved === "te") set(saved);
    } catch { /* The switch also works in memory. */ }
  }, []);
  function setLang(value: Lang) {
    set(value);
    try { localStorage.setItem("campusbridge.lang", value); } catch { /* Session only. */ }
  }
  return { lang, setLang };
}

export function Brand() {
  return <Link href="/" className={css.brand}><span aria-hidden="true" />CampusBridge</Link>;
}

export function Header({lang, setLang, children, action}: ReturnType<typeof useLanguage> & { children?: ReactNode; action?: ReactNode }) {
  return <header className={css.header}>
    <div className={css.container}>
      <Brand />
      {children && <nav>{children}</nav>}
      <div className={css.actions}>
        <label className={css.lang}>
          <Globe2 size={18} />
          {lang.toUpperCase()} <ChevronDown size={14} />
          <select aria-label={ui.lang[lang]} value={lang} onChange={e => setLang(e.target.value as Lang)}>
            <option value="en">English</option><option value="te">తెలుగు</option><option value="hi">हिन्दी</option>
          </select>
        </label>
        {action}
      </div>
    </div>
  </header>;
}

export function Art({agent}: {agent: Agent | "build"}) {
  const i = agent === "build" ? 7 : agents.indexOf(agent);
  return <span className={css.art} aria-hidden="true" style={{backgroundPosition: (i % 4) * 100 / 3 + "% " + (i > 3 ? 100 : 0) + "%"}} />;
}

export function AgentCard({agent, lang, title, summary, onOpen}: {
  agent: Agent; lang: Lang; title?: string; summary?: string; onOpen?: () => void;
}) {
  const content = <>
    <Art agent={agent} />
    <span className={css.cardArrow}><ArrowUpRight size={19} /></span>
    <strong>{title ?? names[agent][lang]}</strong>
    <span className={css.blurb}>{summary ?? descriptions[agent][lang]}</span>
  </>;
  const props = {className: css.card, "data-agent": agent};
  return onOpen ? <button {...props} onClick={onOpen}>{content}</button>
    : <Link {...props} href={"/dashboard?agent=" + agent}>{content}</Link>;
}

export function Footer({lang}: {lang: Lang}) {
  return <footer className={css.footer}>
    <div className={css.container}><Brand />
      <span>Tech Pros · HackWithAditya 2026</span>
      <Link href="/campus">{ui.campus[lang]} <ArrowUpRight size={15} /></Link>
    </div>
  </footer>;
}
