import type { Metadata } from "next";
import { Landing } from "@/frontend/components/bridge/Landing";

export const metadata: Metadata = {
  title: { absolute: "CampusBridge — AI agents for campus life" },
  description: "Try seven campus agents for circular approvals, career matching, résumé feedback, campus questions, placement practice and publishing.",
  icons: { icon: "/bridge/mark.svg" },
};

export default function Home() {
  return <Landing />;
}
