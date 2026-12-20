"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { SignOutButton } from "@/frontend/components/auth/SignOutButton";
import { api, type CampaignDetail } from "./api";
import { LoginScreen } from "./components/login-screen";
import { Dashboard } from "./components/dashboard";
import { CreateCampaign } from "./components/create-campaign";
import { CalendarView } from "./components/calendar";
import { CampaignDetailView } from "./components/campaign-detail";
import { CampaignIntake } from "./components/campaign-intake";
import { SocialAccounts } from "./components/social-accounts";
import { MediaLibrary } from "./components/media-library";
import { SeoPage } from "./components/seo-page";
import { AnalyticsView } from "./components/analytics";
import { Activity } from "./components/activity";
import { BlogAgent } from "./components/blog-agent";
import { BlogPostDetail } from "./components/blog-post-detail";
import { GuidedPostDetail, GuidedPostForm, StudioBrand, StudioPosts } from "./components/guided-post";
import { ErrorNote } from "./ui";
import type { BrandSettings, Campaign } from "@/shared/marketing/domain";

import type { ComponentType } from "react";
import {
  LayoutGrid,
  Plus,
  PenTool,
  ClipboardCheck,
  CalendarDays,
  Send,
  FileText,
  Share2,
  Image as ImageIcon,
  Search,
  BarChart3,
  Activity as ActivityIcon,
  Palette,
} from "lucide-react";

export type SectionId =
  | "dashboard" | "create" | "queue" | "calendar" | "published" | "drafts"
  | "accounts" | "media" | "seo" | "analytics" | "activity" | "campaign" | "intake"
  | "blog" | "blogPost" | "brand" | "guided" | "editPost" | "legacyCreate";

const NAV: { id: SectionId; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: "create", label: "Create post", icon: Plus },
  { id: "dashboard", label: "Posts", icon: LayoutGrid },
  { id: "queue", label: "Approvals", icon: ClipboardCheck },
  { id: "calendar", label: "Schedule", icon: CalendarDays },
  { id: "brand", label: "Brand", icon: Palette },
  { id: "accounts", label: "Social accounts", icon: Share2 },
  { id: "blog", label: "AI Blog Agent", icon: PenTool },
  { id: "legacyCreate", label: "Advanced campaign", icon: Plus },
  { id: "published", label: "Published", icon: Send },
  { id: "drafts", label: "Drafts", icon: FileText },
  { id: "media", label: "Media Library", icon: ImageIcon },
  { id: "seo", label: "SEO & Audit", icon: Search },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "activity", label: "Agent Activity", icon: ActivityIcon },
];

export default function StudioApp({ portalSignIn }: { portalSignIn: boolean }) {
  const searchParams = useSearchParams();
  const [auth, setAuth] = useState<Awaited<ReturnType<typeof api.me>> | null>(null);
  const [section, setSection] = useState<SectionId>(() => {
    const s = searchParams?.get("section") as SectionId | null;
    return s && NAV.some((n) => n.id === s) ? s : "create";
  });
  const [activeCampaign, setActiveCampaign] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [filter, setFilter] = useState<string>("");
  const [activePost, setActivePost] = useState<string | null>(() => searchParams?.get("postId") ?? null);
  const [brand, setBrand] = useState<BrandSettings["colors"]>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = searchParams?.get("section") as SectionId | null;
    if (s && NAV.some((n) => n.id === s)) {
      setSection(s);
    }
    const p = searchParams?.get("postId");
    if (p) {
      setActivePost(p);
      setSection("blogPost");
    }
  }, [searchParams]);

  const refresh = useCallback(async () => {
    const result = await api.studioIndex();
    setCampaigns(result.campaigns);
    setBrand(result.brand.colors);
  }, []);

  useEffect(() => {
    api.me().then(setAuth).catch(() => setAuth({ok:false,dev:false,reviewer:false}));
  }, []);

  useEffect(() => {
    if (auth?.ok) void refresh().catch((e: Error) => setError(e.message));
  }, [auth, refresh]);

  const openCampaign = useCallback(async (id: string) => {
    setError(null);
    setBusy(true);
    try {
      const next = await api.studioDetail(id);
      setActiveCampaign(id);
      setDetail(next);
      setSection(next.campaign.studioReviewVersion === undefined ? "campaign" : "guided");
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }, []);

  const requestedCampaign = searchParams?.get("campaignId");
  useEffect(() => {
    if (auth?.ok && requestedCampaign && /^camp_[a-z0-9_]+$/i.test(requestedCampaign)) {
      void openCampaign(requestedCampaign);
    }
  }, [auth?.ok, requestedCampaign, openCampaign]);

  /**
   * A campaign that has not been through the interview opens *in* the
   * interview. Sending a DRAFT straight to the detail view is what let an
   * admin hit "Run Agent Pipeline" on a campaign whose only fact was its title.
   */
  const openCampaignSmart = useCallback(async (id: string) => {
    if (campaigns.some(c => c.id === id && c.studioReviewVersion !== undefined)) return openCampaign(id);
    setActiveCampaign(id);
    try {
      const intake = await api.intake(id);
      if (intake.phase !== "confirm" || !intake.canGenerate) {
        setSection("intake");
        return;
      }
    } catch {
      // Intake state is an optimisation, not a gate — if it cannot be read,
      // fall through to the normal detail view rather than blocking the admin.
    }
    setDetail(await api.detail(id));
    setSection("campaign");
  }, [campaigns, openCampaign]);

  const reloadCampaign = useCallback(async (id: string) => {
    setDetail(await api.detail(id));
    void refresh();
  }, [refresh]);

  /**
   * Leave the interview and start the pipeline. Navigation happens first so the
   * admin lands on the campaign and watches the agents work, rather than
   * staring at a frozen wizard for the length of the run.
   */
  const runPipeline = useCallback(async (id: string) => {
    setActiveCampaign(id);
    setDetail(await api.detail(id));
    setSection("campaign");
    try {
      await api.generate(id);
    } catch {
      // The failure is recorded as an agent run and reflected in the campaign
      // status; the detail view surfaces it. Nothing useful to do here.
    }
    setDetail(await api.detail(id));
    void refresh();
  }, [refresh]);

  if (!auth) return <p role="status" className="container-page py-12 text-sm text-ink-soft">Opening Marketing Studio…</p>;
  if (!auth.ok) return <LoginScreen onLogin={setAuth} />;
  const contributorSections: SectionId[] = ["create", "dashboard", "brand", "guided", "editPost"];
  const visibleSection = auth.reviewer || contributorSections.includes(section) ? section : "create";
  const menu = NAV.filter(entry => auth.reviewer || contributorSections.includes(entry.id));

  function navigate(next: SectionId) {
    setSection(next);
    setError(null);
    if (["dashboard", "queue", "calendar"].includes(next)) void refresh().catch((e: Error) => setError(e.message));
  }

  function renderSection({id, label, icon: Icon}: typeof NAV[number]) {
    return (
      <button key={id} onClick={() => navigate(id)} aria-current={visibleSection === id ? "page" : undefined}
        className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3.5 py-2.5 text-left text-sm font-medium text-ink-soft transition hover:bg-white aria-[current=page]:bg-gold aria-[current=page]:font-bold aria-[current=page]:text-navy">
        <Icon className="h-4 w-4 shrink-0" />
        {label}
      </button>
    );
  }

  const filtered = filter
    ? campaigns.filter((c) => c.status === filter)
    : campaigns.filter((c) => !c.deletedAt);

  return (
    <div className="min-h-screen bg-surface-subtle text-navy">
      <div className="border-b border-surface-border bg-white shadow-xs">
        <div className="container-page flex min-h-16 flex-wrap items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-3">
            <Image src="/assets/logos/cropped-logo.png" width={43} height={43} alt="BVCITS" className="object-contain" />
            <div>
              <p className="font-display text-base font-bold leading-tight text-navy">Marketing Studio</p>
              <p className="text-xs text-ink-muted">{auth.reviewer ? "Administrator" : "Faculty"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {portalSignIn && <Link href="/dashboard" className="text-sm font-semibold text-ink-soft hover:underline">My dashboard</Link>}
            {portalSignIn ? <SignOutButton /> : <button
              onClick={() => void api.logout().then(() => setAuth({ ok: false, dev: false, reviewer: false }))}
              className="text-xs font-semibold text-ink-muted hover:text-crimson"
            >
              Sign out
            </button>}
          </div>
        </div>
      </div>

      <div className="container-page flex gap-6 py-8">
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav aria-label="Marketing Studio" className="sticky top-6 space-y-1">
            {menu.filter(item => NAV.indexOf(item) < 5).map(renderSection)}
            {auth.reviewer && <details open={NAV.slice(5).some(item => item.id === section)}>
              <summary className="cursor-pointer p-3 text-sm font-medium">Studio tools</summary>
              {NAV.slice(5).map(renderSection)}
            </details>}
          </nav>
        </aside>
        <div className="min-w-0 flex-1">
          <select aria-label="Studio section" className="mb-4 w-full rounded-lg border border-surface-border bg-white p-3 lg:hidden" value={visibleSection} onChange={e => navigate(e.target.value as SectionId)}>
            {!menu.some(n => n.id === visibleSection) && <option value={visibleSection} disabled>Post details</option>}
            {menu.map(n => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
          <ErrorNote message={error} />
          {busy && <p role="status" className="mb-2 text-sm text-ink-muted">Working…</p>}
          {visibleSection === "dashboard" && <StudioPosts campaigns={campaigns.filter(campaign => !campaign.deletedAt)} title={auth.reviewer ? "Posts" : "My posts"} onOpen={openCampaignSmart} />}
          {visibleSection === "create" && <GuidedPostForm onReady={id => { void openCampaign(id); void refresh(); }} />}
          {visibleSection === "brand" && <StudioBrand colors={brand} />}
          {visibleSection === "editPost" && detail && <GuidedPostForm key={detail.campaign.id} draft={detail} onReady={id => { void openCampaign(id); void refresh(); }} />}
          {visibleSection === "guided" && detail && <GuidedPostDetail key={detail.campaign.id} detail={detail} reviewer={auth.reviewer} busy={busy}
            onBack={() => navigate("dashboard")} onEdit={() => setSection("editPost")} onAction={action => {
              if (busy) return;
              setBusy(true);
              setError(null);
              void action().then(async () => {
                setDetail(await api.studioDetail(detail.campaign.id));
                await refresh();
              }).catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
            }} />}
          {auth.reviewer && <>
          {section === "legacyCreate" && <CreateCampaign onCreated={(id) => { setActiveCampaign(id); setSection("intake"); }} />}
          {section === "intake" && activeCampaign && (
            <CampaignIntake
              id={activeCampaign}
              onGenerate={() => void runPipeline(activeCampaign)}
              onOpenCampaign={() => void openCampaign(activeCampaign)}
            />
          )}
          {section === "queue" && <StudioPosts campaigns={campaigns.filter(c => c.status === "READY_FOR_REVIEW" && c.studioReviewVersion !== 0)} title="Awaiting approval" onOpen={openCampaign} />}
          {section === "calendar" && <CalendarView campaigns={campaigns} onOpen={openCampaign} />}
          {section === "published" && <Dashboard campaigns={filtered.filter((c) => c.status === "PUBLISHED")} onOpen={openCampaign} onRefresh={refresh} onFilter={setFilter} />}
          {section === "drafts" && <Dashboard campaigns={filtered.filter((c) => ["DRAFT", "NEEDS_INFORMATION", "GENERATING", "CHANGES_REQUESTED", "GENERATION_FAILED"].includes(c.status))} onOpen={openCampaignSmart} onRefresh={refresh} onFilter={setFilter} />}
          {section === "blog" && (
            <BlogAgent
              onOpenPost={(id) => {
                setActivePost(id);
                setSection("blogPost");
              }}
            />
          )}
          {section === "blogPost" && activePost && (
            <BlogPostDetail id={activePost} onBack={() => setSection("blog")} />
          )}
          {section === "accounts" && <SocialAccounts />}
          {section === "media" && <MediaLibrary campaigns={campaigns} />}
          {section === "seo" && <SeoPage campaigns={campaigns} onOpen={openCampaign} />}
          {section === "analytics" && <AnalyticsView campaigns={campaigns} onOpen={openCampaign} />}
          {section === "activity" && <Activity />}
          {section === "campaign" && activeCampaign && (
            <CampaignDetailView
              id={activeCampaign}
              detail={detail}
              onBack={() => setSection("dashboard")}
              onReload={() => reloadCampaign(activeCampaign)}
              onOpenIntake={() => setSection("intake")}
            />
          )}
          </>}
        </div>
      </div>
    </div>
  );
}
