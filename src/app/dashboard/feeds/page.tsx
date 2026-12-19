import { redirect } from "next/navigation";

/** Feed sources, refreshes and retired listings all live on the Opportunities Agent page. */
export default function FeedsPage() {
  redirect("/dashboard/opportunities/agent");
}
