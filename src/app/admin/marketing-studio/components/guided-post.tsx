"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CalendarClock, Check, FileText, ImagePlus, LoaderCircle, Send, Sparkles } from "lucide-react";
import type { BrandSettings, Campaign, Platform } from "@/shared/marketing/domain";
import { STUDIO_BRAND_PROMPT, STUDIO_BRAND_REFERENCE, STUDIO_IMAGE_MODE_FIELD, STUDIO_PLATFORMS, STUDIO_PLATFORM_LABELS, STUDIO_SAMPLE_EVENT, studioStatus, type StudioImageMode } from "@/shared/marketing/studio";
import { api, fmtDate, type CampaignDetail } from "../api";
import { Button, Card, Empty, ErrorNote, Field, inputCls, Pill } from "../ui";
import { SocialFeedPreview } from "./social-feed-preview";

const media = (asset: string) => `/api/marketing/studio?asset=${encodeURIComponent(asset)}`;

async function resizePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const drawing = canvas.getContext("2d");
    if (!drawing) throw new Error("This browser could not prepare the photograph.");
    drawing.fillStyle = "white";
    drawing.fillRect(0, 0, canvas.width, canvas.height);
    drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not read the photograph.")), "image/jpeg", 0.83));
  } finally {
    bitmap.close();
  }
}

export function GuidedPostForm({ draft, onReady }: { draft?: CampaignDetail; onReady: (id: string) => void }) {
  const values = new Map(draft?.facts.map(fact => [fact.field, String(fact.value ?? "")]));
  const [fields, setFields] = useState(() => ({
    title: values.get("title") ?? "", date: values.get("date") ?? "",
    venue: values.get("venue") ?? "", description: values.get("description") ?? "",
  }));
  const [imageMode, setImageMode] = useState<StudioImageMode>(!draft || values.get(STUDIO_IMAGE_MODE_FIELD) === "chatgpt" ? "chatgpt" : "template");
  const [savedId, setSavedId] = useState(draft?.campaign.id);
  const [files, setFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const previousPhotos = draft?.assets.filter(asset => !asset.aiGenerated && !asset.archived && asset.type === "image") ?? [];

  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file));
    setPhotoPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [files]);

  async function useSample() {
    setBusy("Loading sample event…");
    setError(null);
    try {
      const { photo, ...sample } = STUDIO_SAMPLE_EVENT;
      const response = await fetch(photo);
      if (!response.ok) throw new Error("The sample campus photograph could not be loaded.");
      const image = await response.blob();
      setFields(sample);
      setFiles([new File([image], "bvcits-campus.jpg", { type: "image/jpeg" })]);
    } catch {
      setError("The sample campus photograph could not be loaded. Try again or choose your own photos.");
    } finally { setBusy(""); }
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy("Saving event details…");
    setError(null);
    try {
      if (savedId) form.set("id", savedId);
      const images = await Promise.all(files.map(resizePhoto));
      for (const [index, image] of images.entries()) form.append("photos", image, `event-photo-${index + 1}.jpg`);
      const { campaign } = await api.studioSave(form);
      setSavedId(campaign.id);
      setBusy(imageMode === "chatgpt" ? "Generating ChatGPT preview…" : "Creating your post preview…");
      await api.studioAction(campaign.id, "generate");
      onReady(campaign.id);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not create the preview.");
    } finally { setBusy(""); }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{draft ? "Edit event post" : "Create an event post"}</h1>
          <p className="mt-2 text-sm text-ink-soft">Add the event details and photos to create a branded post for review.</p>
        </div>
        {!draft && <Button type="button" variant="ghost" disabled={Boolean(busy)} onClick={useSample}>
          <FileText className="h-4 w-4" aria-hidden="true" /> Use sample event
        </Button>}
      </div>
      <form onSubmit={generate} className="mt-6 grid items-start gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5 sm:p-6">
          <fieldset disabled={Boolean(busy)} className="space-y-4">
            <Field label="Event name"><input name="title" required minLength={3} maxLength={100} value={fields.title} onChange={event => setFields({ ...fields, title: event.target.value })} placeholder="e.g. CSE coding workshop" className={inputCls} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Event date"><input name="date" type="date" required value={fields.date} onChange={event => setFields({ ...fields, date: event.target.value })} className={inputCls} /></Field>
              <Field label="Venue (optional)"><input name="venue" maxLength={80} value={fields.venue} onChange={event => setFields({ ...fields, venue: event.target.value })} placeholder="e.g. Seminar Hall 2" className={inputCls} /></Field>
            </div>
            <Field label="What should people know about the event?"><textarea name="description" required minLength={10} maxLength={1000} rows={4} value={fields.description} onChange={event => setFields({ ...fields, description: event.target.value })} placeholder="Describe what happened or what participants can expect." className={inputCls} /></Field>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Prepare for</legend>
              <div className="flex flex-wrap gap-2">{STUDIO_PLATFORMS.map(platform => (
                <label key={platform} className="flex items-center gap-2 rounded-lg border border-surface-border px-3 py-2 text-sm has-[:checked]:border-goldDark has-[:checked]:bg-amber-50">
                  <input type="checkbox" name="platforms" value={platform} defaultChecked={draft?.campaign.schedule?.platforms.includes(platform) ?? platform === "instagram"} className="accent-amber-700" />
                  {STUDIO_PLATFORM_LABELS[platform]}
                </label>
              ))}</div>
            </fieldset>
          </fieldset>
        </Card>
        <Card className="space-y-4 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2"><h2 className="font-display text-lg font-bold">Event photos</h2><span className="text-sm text-ink-muted">{files.length || previousPhotos.length} / 3</span></div>
          <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-surface-border bg-surface-subtle px-4 py-6 text-center focus-within:ring-2 focus-within:ring-goldDark">
            <ImagePlus className="mb-2 h-6 w-6 text-amber-800" aria-hidden="true" />
            <span className="text-sm font-semibold">{files.length || previousPhotos.length ? "Replace photos" : "Choose photos"}</span>
            <span className="mt-1 text-xs text-ink-muted">Up to 3 JPG, PNG or WebP photos</span>
            <input type="file" aria-label="Event photos" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={Boolean(busy)} onChange={event => {
              const next = Array.from(event.target.files ?? []);
              if (!next.length) return;
              if (next.length > 3) { setError("Choose up to three photographs."); return; }
              setError(null);
              setFiles(next);
            }} />
          </label>
          {(photoPreviews.length > 0 || previousPhotos.length > 0) && (
            <div className="grid grid-cols-3 gap-2">
              {(photoPreviews.length ? photoPreviews : previousPhotos.map(photo => media(photo.id))).map((url, index) => (
                <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-surface-border" key={url}>
                  <Image src={url} alt={`Event photograph ${index + 1}`} fill unoptimized className="object-cover" />
                </div>
              ))}
            </div>
          )}
          <fieldset disabled={Boolean(busy)} className="space-y-2 border-t border-surface-border pt-4">
            <legend className="sr-only">Post design</legend>
            <div className="flex flex-wrap gap-2">{(["chatgpt", "template"] as const).map(mode => (
              <label key={mode} className="flex items-center gap-2 rounded-lg border border-surface-border px-3 py-2 text-sm has-[:checked]:border-goldDark has-[:checked]:bg-amber-50">
                <input type="radio" name={STUDIO_IMAGE_MODE_FIELD} value={mode} checked={imageMode === mode} onChange={() => setImageMode(mode)} className="accent-amber-700" />
                {mode === "chatgpt" ? "ChatGPT design" : "Brand template"}
              </label>
            ))}</div>
            <p className="text-xs leading-relaxed text-ink-soft">{imageMode === "chatgpt" ? "ChatGPT uses your photos, the official BVCITS crest and brand colors as design references." : "Use a fixed college layout with your photos and the official BVCITS crest."}</p>
          </fieldset>
          <ErrorNote message={error} />
          <Button type="submit" disabled={Boolean(busy) || !(files.length || previousPhotos.length)} className="w-full">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
            {busy || "Generate preview"}
          </Button>
          {busy && <p className="sr-only" role="status">{busy}</p>}
        </Card>
      </form>
    </div>
  );
}

export function StudioPosts({ campaigns, title, onOpen }: { campaigns: Campaign[]; title: string; onOpen: (id: string) => void }) {
  return <div>
    <h1 className="mb-5 font-display text-3xl font-extrabold tracking-tight">{title}</h1>
    {campaigns.length ? <div className="overflow-hidden rounded-2xl border border-surface-border bg-white">
      {campaigns.map(campaign => (
        <button type="button" onClick={() => onOpen(campaign.id)} key={campaign.id} className="flex w-full flex-wrap items-center justify-between gap-3 border-b border-surface-border px-5 py-4 text-left last:border-b-0 hover:bg-surface-subtle">
          <span><strong className="block break-words">{campaign.title}</strong><span className="text-sm text-ink-muted">{fmtDate(campaign.updatedAt)}</span></span>
          <span className="flex items-center gap-3"><Pill>{studioStatus(campaign)}</Pill><ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
        </button>
      ))}
    </div> : <Empty text="No posts here yet." />}
  </div>;
}

export function GuidedPostDetail({ detail, reviewer, busy, onEdit, onBack, onAction }: {
  detail: CampaignDetail; reviewer: boolean; busy: boolean; onEdit: () => void; onBack: () => void;
  onAction: (action: () => Promise<unknown>) => void;
}) {
  const { campaign, content, assets, audit } = detail;
  const maxVersion = Math.max(0, ...content.map(item => item.version));
  const version = campaign.approvedVersion || campaign.studioReviewVersion || maxVersion;
  const previews = content.filter(item => item.version === version);
  const [selected, setSelected] = useState<Platform | "youtube">();
  const [schedule, setSchedule] = useState(false);
  const [when, setWhen] = useState("");
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const [accounts, setAccounts] = useState<Awaited<ReturnType<typeof api.accounts>> | null>(null);
  const previewAsset = (platform: Platform) => assets.find(asset => asset.aiGenerated && !asset.archived && asset.metadata?.contentVersion === version && asset.metadata?.platform === platform);
  const view = selected === "youtube"
    ? previews.find(item => item.platform === "facebook" && previewAsset(item.platform))
      ?? previews.find(item => item.platform === "linkedin" && previewAsset(item.platform))
      ?? previews.find(item => previewAsset(item.platform))
      ?? previews[0]
    : previews.find(item => item.platform === selected) ?? previews[0];
  const channel = selected === "youtube" ? selected : view?.platform;
  const image = view && previewAsset(view.platform);
  const submitted = Boolean(campaign.studioReviewVersion);
  const canReview = reviewer && campaign.status === "READY_FOR_REVIEW" && submitted;
  const edit = !submitted && ["DRAFT", "CHANGES_REQUESTED", "GENERATION_FAILED", "READY_FOR_REVIEW"].includes(campaign.status);
  const feedback = [...audit].reverse().find(entry => entry.action === "studio_returned");
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    if (!canReview) return;
    let active = true;
    api.accounts().then(data => { if (active) setAccounts(data); }).catch(() => {});
    return () => { active = false; };
  }, [canReview]);

  const platforms = previews.map(item => item.platform);
  const unconnected = accounts ? platforms.filter(platform => !accounts.accounts.some(account => account.platform === platform && ["connected", "mock"].includes(account.status))) : [];
  const simulated = (job: CampaignDetail["jobs"][number]) => job.platformPostId?.startsWith("mock-post-") === true;
  const testPublication = detail.jobs.length > 0 && detail.jobs.every(simulated);

  function publish() {
    onAction(() => api.studioApprove(campaign.id, { platforms, publishNow: !schedule, version, tz: zone,
      scheduledAt: schedule ? new Date(when).toISOString() : undefined }));
  }

  return <div>
    <button onClick={onBack} className="mb-4 inline-flex items-center gap-2 py-2 text-sm font-semibold text-ink-soft"><ArrowLeft className="h-4 w-4" /> Posts</button>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="min-w-0 break-words font-display text-3xl font-extrabold tracking-tight">{campaign.title}</h1>
      <span role="status" aria-label="Post status"><Pill tone={testPublication ? "info" : "neutral"}>{testPublication ? "Published in test mode" : studioStatus(campaign)}</Pill></span>
    </div>
    <div className="grid items-start gap-5 xl:grid-cols-[1.38fr_1fr]">
      <Card className="space-y-4">
        {view && channel ? <>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preview channel">
            {[...previews.map(item => ({ id: item.platform, label: STUDIO_PLATFORM_LABELS[item.platform] })), { id: "youtube" as const, label: "YouTube" }].map(item => (
              <button key={item.id} type="button" onClick={() => setSelected(item.id)} aria-pressed={channel === item.id} className="rounded-lg border border-surface-border bg-white px-3 py-2 text-sm font-semibold hover:border-goldDark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-goldDark aria-pressed:border-goldDark aria-pressed:bg-amber-50">{item.label}</button>
            ))}
          </div>
          <SocialFeedPreview channel={channel} source={view.platform} title={campaign.title} caption={view.body} image={image && media(image.id)} />
        </> : <Empty text="Generate the post to see a preview." />}
        {typeof image?.metadata?.imageModel === "string" && <p className="text-xs font-medium text-ink-soft">Artwork generated with ChatGPT</p>}
      </Card>
      <Card className="space-y-4">
        <h2 className="font-display text-lg font-bold">{canReview ? "Approve and publish" : "Post status"}</h2>
        {campaign.status === "CHANGES_REQUESTED" && feedback?.detail.note != null && <p className="rounded-lg bg-amber-50 p-3 text-sm">{String(feedback.detail.note)}</p>}
        {detail.quality?.verdict === "needs_correction" && <ul className="list-disc space-y-1 pl-5 text-sm text-maroon">{detail.quality.issues.filter(issue => issue.severity === "critical").map((issue, i) => <li key={i}>{issue.message}</li>)}</ul>}
        {edit && <Button variant="ghost" onClick={onEdit} disabled={busy} className="w-full">Edit event details</Button>}
        {campaign.status === "READY_FOR_REVIEW" && !submitted && <Button disabled={busy} onClick={() => onAction(() => api.studioAction(campaign.id, "submit", version))} className="w-full"><Send className="h-4 w-4" /> Send for approval</Button>}
        {campaign.status === "READY_FOR_REVIEW" && submitted && !reviewer && <p className="text-sm text-ink-soft">An administrator will review this version before it can be scheduled or published.</p>}
        {reviewer && campaign.status === "APPROVED" && <Button onClick={() => onAction(() => api.studioApprove(campaign.id, { version, resume: true }))} disabled={busy} className="w-full">Resume scheduling</Button>}
        {canReview && <>
          {accounts?.mockMode && <p className="rounded-lg bg-amber-50 p-3 text-sm">Test mode records a simulated publication.</p>}
          {unconnected.length > 0 && <p className="text-sm text-maroon">Connect {unconnected.map(platform => STUDIO_PLATFORM_LABELS[platform]).join(", ")} in Social Accounts before approving.</p>}
          <fieldset className="space-y-2">
            <legend className="sr-only">Publishing time</legend>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="timing" checked={!schedule} onChange={() => setSchedule(false)} /> Publish after approval</label>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="timing" checked={schedule} onChange={() => setSchedule(true)} /> Schedule for later</label>
          </fieldset>
          {schedule && <Field label={`Publish date and time (${zone})`}><input type="datetime-local" value={when} onChange={event => setWhen(event.target.value)} className={inputCls} /></Field>}
          <Button disabled={busy || !accounts || unconnected.length > 0 || (schedule && (!when || Date.parse(when) <= Date.now()))} onClick={publish} className="w-full">
            {schedule ? <CalendarClock className="h-4 w-4" /> : <Check className="h-4 w-4" />} {schedule ? "Approve and schedule" : "Approve and publish now"}
          </Button>
          {returning ? <>
            <Field label="What should change?"><textarea value={note} onChange={event => setNote(event.target.value)} maxLength={500} className={inputCls} rows={3} /></Field>
            <Button variant="ghost" disabled={busy || !note.trim()} onClick={() => onAction(() => api.studioAction(campaign.id, "return", version, note))} className="w-full">Return to author</Button>
          </> : <Button variant="ghost" disabled={busy} onClick={() => setReturning(true)} className="w-full">Request changes</Button>}
        </>}
        {detail.jobs.length > 0 && <ul className="space-y-2 text-sm">{detail.jobs.map(job => (
          <li key={job.id} className="rounded-lg border border-surface-border p-3"><strong>{STUDIO_PLATFORM_LABELS[job.platform]}</strong> · {simulated(job) ? "Simulated upload complete" : job.status}
            <p className="mt-1 text-ink-muted">{fmtDate(job.scheduledFor)}</p>
            {simulated(job) && <p className="mt-1 break-all text-xs text-ink-muted">{job.platformPostId}</p>}
            {job.error && <p className="mt-1 text-maroon">{job.error}</p>}</li>
        ))}</ul>}
      </Card>
    </div>
  </div>;
}

export function StudioBrand({ colors }: { colors?: BrandSettings["colors"] }) {
  return <div>
    <h1 className="mb-5 font-display text-3xl font-extrabold tracking-tight">BVCITS brand</h1>
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_1.12fr]">
      <Card className="space-y-5">
        <div className="flex items-center gap-3"><Image src="/assets/logos/cropped-logo.png" alt="BVCITS crest" width={64} height={64} className="object-contain" /><h2 className="font-display text-lg font-bold">BVC Institute of Technology & Science</h2></div>
        {colors && <ul className="flex flex-wrap gap-3">{(["gold", "ivory", "charcoal"] as const).map(name => <li key={name} className="rounded-xl border border-surface-border p-2 text-sm capitalize"><span className="mb-1 block h-9 w-16 rounded border border-black/10" style={{backgroundColor:colors[name]}} />{name}<span className="block text-xs text-ink-muted">{colors[name]}</span></li>)}</ul>}
        <details className="space-y-3 border-t border-surface-border pt-3"><summary className="cursor-pointer font-semibold">Creative prompt</summary><p className="text-sm leading-relaxed text-ink-soft">{STUDIO_BRAND_PROMPT}</p></details>
        <a href={STUDIO_BRAND_REFERENCE} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-amber-900 underline">Official BVCITS poster reference</a>
      </Card>
      <Card className="overflow-hidden p-0" >
        <div className="flex items-center gap-3 bg-[#F8F6F0] px-5 py-3"><Image src="/assets/logos/cropped-logo.png" alt="" width={40} height={40} /><p className="text-sm font-bold uppercase">BVC Institute of Technology & Science</p></div>
        <Image src="/assets/images/l1-scaled.jpg" alt="BVCITS campus photograph" width={800} height={440} className="aspect-[1.9] w-full bg-navy object-cover" />
        <div className="border-t-4 border-gold bg-[#F8F6F0] px-5 py-4"><h2 className="font-display text-2xl font-extrabold">Campus workshop</h2><p className="mt-1 text-sm text-ink-muted">Sample event layout</p></div>
      </Card>
    </div>
  </div>;
}
