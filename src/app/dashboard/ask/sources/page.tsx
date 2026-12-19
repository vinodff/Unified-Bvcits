import { redirect } from "next/navigation";

/** The records moved to a public page so citations work for every visitor. */
export default function SourcesPage() {
  redirect("/campus-records");
}
