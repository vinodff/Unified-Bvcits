"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, CircleHelp, Pencil, Plus, Trash2, X } from "lucide-react";
import { agents, isAgent, limits, readCustomAgents, workspace, type Agent, type CustomAgent, type Lang } from "@/shared/bridge/catalog";
import type { UserRole } from "@/shared/auth/roles";
import { examples, exams } from "@/shared/bridge/tools/model";
import { AgentCard, Art, Footer, Header, useLanguage } from "./Common";
import { names, prompts, steps, ui } from "./copy";
import css from "./bridge.module.css";

const loading = () => <div role="status" className={css.loader}>…</div>;
const Circulars = dynamic(() => import("./circulars/Circulars").then(mod => mod.Circulars), { loading });
const AgentTools = dynamic(() => import("./tools/AgentTools").then(mod => mod.AgentTools), { loading });
const Assistant = dynamic(() => import("./assistant/Assistant").then(mod => mod.Assistant), { loading });

type Panel =
  | { type: "agent"; agent: Agent; custom?: CustomAgent; job?: string; profile?: number }
  | { type: "builder"; custom?: CustomAgent }
  | { type: "delete"; custom: CustomAgent }
  | { type: "tour" };

type Props = {
  role: UserRole | null;
  authEnabled: boolean;
  serviceEnabled: boolean;
  build: boolean;
  denied: boolean;
  initialAgent?: string;
};

function Dialog({ title, lang, agent, close, children }: {
  title: string; lang: Lang; agent?: Agent; close: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return <dialog className={css.dialog} ref={dialog} onCancel={close} aria-labelledby="dialog-title">
    <div className={css.dialogHead}>
      <Art agent={agent ?? "build"} /><h2 id="dialog-title">{title}</h2>
      <button aria-label={ui.close[lang]} onClick={close}><X size={21}/></button>
    </div>
    <div className={css.dialogBody}>{children}</div>
  </dialog>;
}

function Builder({ custom, lang, save }: {
  custom?: CustomAgent; lang: Lang; save: (value: CustomAgent) => void;
}) {
  const [agent, setAgent] = useState<Agent>(custom?.agent ?? "circulars");
  const [name, setName] = useState(custom?.name ?? "");
  const [preset, setPreset] = useState(custom?.preset ?? "");
  const example = agent === "assistant" ? ui.question[lang] :
    agent === "circulars" ? ui.details[lang] : examples[agent];
  return <form className={css.builder} onSubmit={event => {
    event.preventDefault();
    if (name.trim() && preset.trim()) save({
      id: custom?.id ?? crypto.getRandomValues(new Uint32Array(4)).join('-'), name: name.trim(), agent, preset: preset.trim(),
    });
  }}>
    <label>{ui.name[lang]}
      <input placeholder={ui.alias[lang]} required maxLength={limits.name} value={name} onChange={e => setName(e.target.value)}/>
    </label>
    <label>{ui.template[lang]}
      <select value={agent} onChange={event => {
        const id = event.target.value;
        if (isAgent(id)) {
          setAgent(id);
          setPreset(id === "exams" ? exams[0] : "");
        }
      }}>
        {agents.map(id => <option key={id} value={id}>{names[id][lang]}</option>)}
      </select>
    </label>
    <label>{prompts[agent][lang]}
      {agent === "exams" ? <select value={preset} onChange={e => setPreset(e.target.value)}>
        {exams.map(exam => <option key={exam}>{exam}</option>)}
      </select> : <textarea placeholder={example} required rows={4} maxLength={limits.preset} value={preset} onChange={e => setPreset(e.target.value)}/>}
    </label>
    {agent !== "exams" && <button type="button" className={css.textLink} onClick={() => setPreset(example)}>
      {ui.example[lang]}
    </button>}
    <p>{ui.note[lang]}</p>
    <button className={css.primary} disabled={!name.trim() || !preset.trim()}>{ui.save[lang]} <ArrowRight size={17} /></button>
  </form>;
}

const storageKey = "campusbridge.agents.v1";
const tourKey = "campusbridge.tour";

export function Dashboard({role, authEnabled, serviceEnabled, build, denied, initialAgent}: Props) {
  const locale = useLanguage();
  const {lang} = locale;
  const [panel, setPanel] = useState<Panel | null>(null);
  useEffect(() => {
    if (isAgent(initialAgent)) setPanel({type: "agent", agent: initialAgent});
    else if (build) setPanel({type: "builder"});
  }, [initialAgent, build]);
  const [custom, setCustom] = useState<CustomAgent[]>([]);
  const [firstVisit, setFirstVisit] = useState(false);
  const [issue, setIssue] = useState<"error" | "duplicate" | null>(null);

  useEffect(() => {
    try {
      setCustom(readCustomAgents(localStorage.getItem(storageKey)));
      setFirstVisit(!localStorage.getItem(tourKey));
    } catch { setIssue("error"); }
  }, []);

  function close() {
    setIssue(null);
    setPanel(null);
    if (build || initialAgent) window.history.replaceState(null, "", "/dashboard");
  }

  function save(next: CustomAgent[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setCustom(next);
      close();
    } catch { setIssue("error"); }
  }

  function upsert(item: CustomAgent) {
    const others = custom.filter(other => other.id !== item.id);
    if (others.some(other => other.name.toLowerCase() === item.name.toLowerCase())) {
      setIssue("duplicate");
      return;
    }
    save([item, ...others]);
  }

  function finishTour() {
    setFirstVisit(false);
    try { localStorage.setItem(tourKey, "done"); } catch { /* Dismiss in memory. */ }
  }

  const link = panel?.type === "agent" && workspace(panel.agent, role, serviceEnabled);
  function showTour() {
    finishTour();
    setPanel({type: "tour"});
  }
  return <div className={css.root} lang={lang}>
    <Header {...locale} action={role ? <Link className={css.dark} href="/dashboard/services">{ui.services[lang]}</Link>
      : authEnabled ? <Link className={css.dark} href="/login">{ui.login[lang]}</Link> : <Link className={css.dark} href="/">{ui.home[lang]}</Link>} />
    <div className={css.workspace}>
      <div className={css.container}>
        {denied && <p role="alert">{ui.denied[lang]}</p>}
        <div className={css.heading}>
          <div><h1>{ui.title[lang]}</h1><p>{ui.sub[lang]}</p></div>
          <button className={css.primary} onClick={() => setPanel({type:"builder"})}><Plus size={19}/>{ui.build[lang]}</button>
        </div>
        {firstVisit && <div className={css.hint}><span>{ui.help[lang]}</span>
          <button className={css.textLink} onClick={showTour}><CircleHelp size={17} />{ui.tour[lang]}</button>
          <button aria-label={ui.close[lang]} onClick={finishTour}><X size={16}/></button>
        </div>}
        {!panel && issue && <p role="alert">{ui[issue][lang]}</p>}
        {custom.length > 0 && <section>
          <h2>{ui.custom[lang]}</h2>
          <div className={css.grid}>
            {custom.map(item => <div key={item.id} className={css.custom}>
              <AgentCard agent={item.agent} title={item.name} summary={names[item.agent][lang]} lang={lang}
                onOpen={() => setPanel({ type:"agent", agent: item.agent, custom: item })}/>
              <div>
                <button onClick={() => setPanel({type:"builder", custom:item})}><Pencil size={15}/>{ui.edit[lang]}</button>
                <button aria-label={ui.remove[lang] + " " + item.name} onClick={() => setPanel({type:"delete", custom:item})}><Trash2 size={16}/></button>
              </div>
            </div>)}
          </div>
        </section>}
        <section>
          {custom.length > 0 && <h2>{ui.builtIn[lang]}</h2>}
          <div className={css.grid}>
            {agents.map(agent => <AgentCard key={agent} agent={agent} lang={lang} onOpen={() => setPanel({type:"agent", agent})} />)}
            <button className={css.buildCard} onClick={showTour}>
              <Art agent="build" /><strong>{ui.tour[lang]} <ArrowRight size={18}/></strong>
            </button>
          </div>
        </section>
      </div>
    </div>
    <Footer lang={lang} />
    {panel && <Dialog key={panel.type === "agent" ? panel.agent : panel.type}
      lang={lang} close={close} agent={panel.type === "agent" ? panel.agent : undefined}
      title={panel.type === "tour" ? ui.tour[lang] : panel.type === "delete" ? ui.confirm[lang] :
        panel.type === "builder" ? (panel.custom ? ui.edit : ui.build)[lang] : panel.custom?.name ?? names[panel.agent][lang]}>
      {panel.type === "agent" && <>
        {panel.agent === "circulars" ? <Circulars lang={lang} preset={panel.custom?.preset}/> :
          panel.agent === "assistant" ? <Assistant lang={lang} preset={panel.custom?.preset}/> :
          <AgentTools agent={panel.agent} lang={lang} preset={panel.job ?? panel.custom?.preset}
            initialProfile={panel.profile} onReview={(job, profile) => setPanel({type: "agent", agent: "resume", job, profile})} />}
        {link && <Link className={css.full} href={link}>{ui.full[lang]} <ArrowUpRight size={16}/></Link>}
      </>}
      {panel.type === "builder" && <Builder lang={lang} custom={panel.custom} save={upsert} />}
      {panel.type === "delete" && <div className={css.confirm}>
        <strong>{panel.custom.name}</strong>
        <button className={css.secondary} onClick={close}>{ui.cancel[lang]}</button>
        <button className={css.danger} onClick={() => save(custom.filter(item => item.id !== panel.custom.id))}>{ui.remove[lang]}</button>
      </div>}
      {panel.type === "tour" && <div className={css.tour}>
        <h3>{ui.howTitle[lang]}</h3>
        <ol>{steps.map(([title, body], i) => <li key={i}><strong>{title[lang]}</strong><p>{body[lang]}</p></li>)}</ol>
        <button className={css.primary} onClick={() => setPanel({ type:"agent", agent:"circulars" })}>{ui.start[lang]} <ArrowRight size={17}/></button>
      </div>}
      {issue && <p role="alert">{ui[issue][lang]}</p>}
    </Dialog>}
  </div>;
}
