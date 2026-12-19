import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { publishedHref } from "@/shared/data/legacy-index";

// Preserve bookmarked institute links. Unknown paths must return a real 404.
export default async function ArchivePage({ params }: { params: Promise<{ slug: string[] }> }) {
  const path = "/" + (await params).slug.join("/");
  if (path === "/sitemap") redirect("/others");
  const destination = publishedHref(path);
  if (destination === path) notFound();
  // A deployment replacing the published site must not redirect to itself.
  if ((await headers()).get("host")?.split(":")[0].toLowerCase() === new URL(destination).hostname)
    redirect("/others");
  redirect(destination);
}
