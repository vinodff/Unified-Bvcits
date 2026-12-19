"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Bell, BriefcaseBusiness, ChevronDown, FileText, GraduationCap, LayoutGrid,
  MapPin, Menu, Settings2, UserRound, X } from "lucide-react";
import { LanguagePicker } from "@/frontend/components/bridge/Controls";
import { SignOutButton } from "@/frontend/components/auth/SignOutButton";
import type { PortalItem } from "@/backend/bridge/navigation";
import { tri, type Lang } from "@/shared/bridge/shared";

const icons = { overview: LayoutGrid, circulars: FileText, notices: Bell, academics: GraduationCap,
  careers: BriefcaseBusiness, manage: Settings2, map: MapPin, profile: UserRound };

interface Props {
  name: string;
  roleLabel: string;
  department: string | null;
  lang: Lang;
  items: PortalItem[];
}

export function PortalHeader({ name, roleLabel, department, lang, items }: Props) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const path = usePathname();
  const [expanded, setExpanded] = useState(false);
  const [group, setGroup] = useState<string | null>(null);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  function close() {
    setGroup(null);
    setExpanded(false);
  }
  useEffect(() => {
    if (!expanded && !group) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) close();
    }
    const wide = window.matchMedia("(min-width: 1024px)");
    wide.addEventListener("change", close);
    window.addEventListener("popstate", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      wide.removeEventListener("change", close);
      window.removeEventListener("popstate", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [expanded, group]);

  function escape(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (group) {
      document.getElementById("portal-trigger-" + group)?.focus();
      setGroup(null);
    } else if (expanded) {
      close();
      toggle.current?.focus();
    }
  }
  // Nested routes should select only the most specific link, e.g. Opportunities Agent.
  const active = items.flatMap(item => "links" in item ? item.links.map(link => link.href) : [item.href])
    .filter(href => path === href || (href !== "/dashboard" && path.startsWith(href + "/")))
    .sort((a, b) => b.length - a.length)[0];

  return <header ref={header} className="portal-header border-b border-surface-border bg-white"
    data-open={expanded} onKeyDown={escape} onKeyUp={event => {
      if (event.key === "Tab" && group && event.target instanceof Element && !event.target.closest(".portal-" + group)) setGroup(null);
    }} onClick={event => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("a")) close();
      else if (!event.target.closest(".portal-item")) setGroup(null);
    }}>
    <div className="portal-bar mx-auto max-w-6xl px-4">
      <div className="portal-identity">
        <Link href="/" className="inline-flex shrink-0 items-center gap-2 font-display text-lg font-extrabold text-ink">
          <Image src="/assets/logos/cropped-logo.png" width={36} height={36} alt="" className="h-9 w-9 object-contain" />
          BVCITS
        </Link>
        <div className="min-w-0 border-l border-surface-border pl-3">
          <p className="truncate text-sm font-semibold text-ink" title={name}>{name}</p>
          <p className="text-xs font-medium text-ink-muted">
            <span className="font-semibold text-crimson">{roleLabel}</span>{department && " · " + department}
          </p>
        </div>
      </div>
      <button ref={toggle} type="button" className="portal-toggle" aria-expanded={expanded} aria-controls="portal-menu"
        aria-label={expanded ? t("Close menu","మెనూ మూసివేయండి","मेनू बंद करें") : t("Open menu","మెనూ తెరవండి","मेनू खोलें")}
        onClick={() => expanded ? close() : setExpanded(true)}>
        {expanded ? <X size={21} aria-hidden /> : <Menu size={21} aria-hidden />}
      </button>
      <div className="portal-account">
        <LanguagePicker lang={lang} compact />
        <SignOutButton failed={t("Sign-out failed. Try again.","నిష్క్రమణ విఫలమైంది. మళ్ళీ ప్రయత్నించండి.","साइन आउट नहीं हुआ। फिर प्रयास करें।")}
          label={t("Sign out","నిష్క్రమించండి","साइन आउट")} pending={t("Signing out…","నిష్క్రమిస్తున్నారు…","साइन आउट हो रहा है…")} />
      </div>
      <nav aria-label={t("Dashboard","డాష్‌బోర్డ్","डैशबोर्ड")} id="portal-menu" className="portal-menu">
        <ul className="portal-items">
          {items.map(item => {
            const Icon = icons[item.key];
            const contents = <><Icon aria-hidden size={17} />{item.label}</>;
            if ("href" in item) return <li key={item.key} className={"portal-item portal-" + item.key}>
              <Link href={item.href} className="portal-main" aria-current={active === item.href ? "page" : undefined}>{contents}</Link>
            </li>;
            const open = group === item.key;
            return <li className={"portal-item portal-" + item.key} key={item.key}>
              <button type="button" className="portal-main" data-current={item.links.some(link => link.href === active)}
                id={"portal-trigger-" + item.key} aria-controls={"portal-links-" + item.key} aria-expanded={open}
                onClick={() => setGroup(open ? null : item.key)}>
                {contents}<ChevronDown size={14} aria-hidden className="portal-caret" />
              </button>
              <ul id={"portal-links-" + item.key} className="portal-links" hidden={!open}>
                {item.links.map(link => <li key={link.href}>
                  <Link href={link.href} aria-current={active === link.href ? "page" : undefined}>{link.label}</Link>
                </li>)}
              </ul>
            </li>;
          })}
        </ul>
      </nav>
    </div>
  </header>;
}
