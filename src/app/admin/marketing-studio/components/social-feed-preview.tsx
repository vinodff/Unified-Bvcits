import Image from "next/image";
import { Bookmark, BriefcaseBusiness, Camera, Globe, Heart, MessageCircle, Play, Repeat2, Send, Share2, ThumbsUp, type LucideIcon } from "lucide-react";
import type { Platform } from "@/shared/marketing/domain";
import { STUDIO_PLATFORM_LABELS } from "@/shared/marketing/studio";

type PreviewChannel = Platform | "youtube";

type FeedStyle = {
  format: string;
  icon: LucideIcon;
  accent: string;
  width: string;
  actions: [string, LucideIcon][];
};

const feeds: Partial<Record<PreviewChannel, FeedStyle>> = {
  instagram: {
    format: "Photo feed", icon: Camera, accent: "bg-amber-100 text-amber-950", width: "max-w-[28rem]",
    actions: [["Like", Heart], ["Comment", MessageCircle], ["Send", Send], ["Save", Bookmark]],
  },
  facebook: {
    format: "Page post", icon: Globe, accent: "bg-sky-100 text-sky-950", width: "max-w-[38rem]",
    actions: [["Like", ThumbsUp], ["Comment", MessageCircle], ["Share", Share2]],
  },
  linkedin: {
    format: "Company update", icon: BriefcaseBusiness, accent: "bg-teal-100 text-teal-950", width: "max-w-[38rem]",
    actions: [["Like", ThumbsUp], ["Comment", MessageCircle], ["Repost", Repeat2], ["Send", Send]],
  },
  youtube: {
    format: "Community post", icon: Play, accent: "bg-rose-100 text-rose-950", width: "max-w-[38rem]",
    actions: [["Like", ThumbsUp], ["Comment", MessageCircle], ["Share", Share2]],
  },
};

const genericFeed: FeedStyle = {
  format: "Post", icon: Globe, accent: "bg-amber-100 text-amber-950", width: "max-w-[38rem]", actions: [],
};

const artworkSizes: Partial<Record<Platform, [number, number]>> = {
  instagram: [1080, 1350], facebook: [1200, 630], linkedin: [1200, 627],
};

export function SocialFeedPreview({ channel, source, title, caption, image }: {
  channel: PreviewChannel;
  source: Platform;
  title: string;
  caption: string;
  image?: string;
}) {
  const label = channel === "youtube" ? "YouTube" : STUDIO_PLATFORM_LABELS[channel];
  const { format, icon: ChannelIcon, accent, width, actions } = feeds[channel] ?? genericFeed;
  const [imageWidth, imageHeight] = artworkSizes[source] ?? [1080, 1350];
  const copy = <p className="whitespace-pre-wrap break-words px-4 py-3.5 text-sm leading-relaxed text-ink sm:px-5">{caption}</p>;
  const actionRow = actions.length > 0 && (
    <ul aria-label="Example post actions" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-surface-border px-4 py-3 text-xs font-medium text-ink-soft sm:gap-x-6 sm:px-5">
      {actions.map(([text, Icon]) => <li key={text} className="inline-flex items-center gap-1.5"><Icon className="size-4" aria-hidden="true" />{text}</li>)}
    </ul>
  );

  return <div className="rounded-xl border border-surface-border bg-surface-subtle p-2.5 sm:p-4">
    <article aria-label={`${label} ${format.toLowerCase()} preview`} className={`mx-auto overflow-hidden rounded-2xl border border-surface-border bg-white shadow-sm ${width}`}>
      <div className="flex items-center gap-2 border-b border-surface-border px-4 py-2.5 text-xs font-semibold sm:px-5">
        <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 ${accent}`}><ChannelIcon className="size-3.5" aria-hidden="true" />{label}</span>
        <span className="text-ink-soft">{format}</span>
      </div>
      <header className="flex items-center gap-3 px-4 pt-4 sm:px-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-surface-border bg-white">
          <Image src="/assets/logos/cropped-logo.png" alt="" width={30} height={30} className="object-contain" />
        </span>
        <div className="min-w-0"><p className="text-sm font-bold leading-tight text-ink">BVCITS Amalapuram</p><p className="mt-1 text-xs text-ink-soft">Marketing Studio preview</p></div>
      </header>
      {channel !== "instagram" && copy}
      {image && <div className={channel === "youtube" ? "mx-4 mb-4 overflow-hidden rounded-xl border border-surface-border sm:mx-5" : channel === "instagram" ? "mt-4 border-t border-surface-border" : "border-t border-surface-border"}>
        <Image src={image} alt={`${label} graphic for ${title}`} width={imageWidth} height={imageHeight} unoptimized className="block h-auto w-full" />
      </div>}
      {actionRow}
      {channel === "instagram" && copy}
    </article>
    {channel === "youtube" && <p className="mx-auto mt-3 max-w-[38rem] px-1 text-xs leading-relaxed text-ink-soft">Preview only · Uses the {STUDIO_PLATFORM_LABELS[source]} draft.</p>}
  </div>;
}
