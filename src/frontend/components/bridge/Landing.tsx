"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, FileUser, GraduationCap, Megaphone, MessageCircleMore, Play, Plus } from "lucide-react";
import { agents } from "@/shared/bridge/catalog";
import { AgentCard, Art, Footer, Header, useLanguage } from "./Common";
import { names, benefits, steps, ui } from "./copy";
import css from "./bridge.module.css";

const pins = [
  ["circulars", Megaphone], ["assistant", MessageCircleMore],
  ["opportunities", BriefcaseBusiness], ["resume", FileUser],
] as const;

export function Landing() {
  const locale = useLanguage();
  const {lang} = locale;
  return <div className={css.root} lang={lang}>
    <Header {...locale} action={<Link href="/dashboard" className={css.dark}>{ui.dashboard[lang]} <ArrowUpRight size={17} /></Link>}>
      <a href="#agents">{ui.agents[lang]}</a>
      <a href="#how">{ui.how[lang]}</a>
      <a href="#why">{ui.why[lang]}</a>
    </Header>
    <section className={css.hero}>
      <Image src="/bridge/campus.webp" fill alt="" preload unoptimized className={css.campus} />
      <div className={css.copy}>
        <span className={css.badge}><GraduationCap size={18} />{ui.tagline[lang]}</span>
        <h1>{ui.line1[lang]}<br />{ui.line2[lang]} <em>{ui.focus[lang]}</em></h1>
        <p>{ui.intro[lang]}</p>
        <div className={css.ctas}>
          <Link href="/dashboard" className={css.primary}>{ui.open[lang]} <ArrowRight size={19} /></Link>
          <Link href="/dashboard?agent=circulars" className={css.secondary}><Play size={15} fill="currentColor" /> {ui.demo[lang]}</Link>
        </div>
      </div>
      <div className={css.pins}>
        {pins.map(([agent, Icon]) => <Link key={agent} data-agent={agent} href={"/dashboard?agent=" + agent}>
          <Icon size={18} strokeWidth={2.2} />{names[agent][lang]}
        </Link>)}
      </div>
    </section>

    <section className={css.library + " " + css.container} id="agents">
      <div className={css.heading}>
        <h2>{ui.meet[lang]}</h2>
        <Link className={css.textLink} href="/dashboard?build=1">{ui.build[lang]} <Plus size={18} /></Link>
      </div>
      <div className={css.grid}>
        {agents.map(agent => <AgentCard key={agent} lang={lang} agent={agent} />)}
        <Link className={css.buildCard} href="/dashboard?build=1">
          <Art agent="build" /><strong>{ui.build[lang]} <Plus size={19}/></strong>
        </Link>
      </div>
    </section>

    <section className={css.how} id="how">
      <div className={css.container}>
        <span className={css.kicker}>{ui.how[lang]}</span>
        <h2>{ui.howTitle[lang]}</h2>
        <ol>
          {steps.map(([title, body], i) => <li key={i}><span>0{i+1}</span><h3>{title[lang]}</h3><p>{body[lang]}</p></li>)}
        </ol>
        <Link className={css.primary} href="/dashboard?agent=circulars">{ui.start[lang]} <ArrowRight size={18}/></Link>
      </div>
    </section>
    <section className={css.why + " " + css.container} id="why">
      <div>
        <span className={css.kicker}>{ui.why[lang]}</span>
        <h2>{ui.whyTitle[lang]}</h2>
        <Link className={css.textLink} href="/dashboard">{ui.explore[lang]} <ArrowRight size={18}/></Link>
      </div>
      <div>{benefits.map(([title, body], i) => <div className={css.benefit} key={i}>
        <Art agent={agents[i + 1]} /><div><h3>{title[lang]}</h3><p>{body[lang]}</p></div>
      </div>)}</div>
    </section>
    <Footer lang={lang}/>
  </div>;
}
