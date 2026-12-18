import type { Metadata } from "next";
import PortalPage from "@/frontend/components/portal/PortalPage";
import { getPortal } from "@/shared/data/portals";

const portal = getPortal("recruiters");

export const metadata: Metadata = {
  title: portal.title,
  description: portal.metaDescription,
};

export default function Page() {
  return <PortalPage portal={portal} />;
}
