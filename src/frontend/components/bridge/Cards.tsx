import { AccessTile } from "@/frontend/components/dashboard/ui";
import { BellRing, NotebookPen, BadgeCheck, CalendarClock, Files, History, Target, FileCheck2, MessagesSquare,
  ListChecks, Send, ShieldCheck } from "lucide-react";
import { bridgeCards } from "@/backend/bridge/cards";
import { type BridgeRole, type Lang, tri } from "@/shared/bridge/shared";

const icons = {
  "circulars/create": NotebookPen, "circulars/request": NotebookPen, "circulars/review": BadgeCheck, "circulars/schedule": CalendarClock,
  circulars: Files, "circulars/history": History, matches: Target, alerts: BellRing, feedback: FileCheck2,
  ask: MessagesSquare, audit: ListChecks, channels: Send, access: ShieldCheck,
};

export function BridgeCards({role, lang}: {role: BridgeRole; lang: Lang}) {
  return (
    <section id="campusbridge" aria-labelledby="bridge-heading" className="scroll-mt-6">
      <h2 id="bridge-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-soft">
        CampusBridge · {tri(lang,"Your tools","మీ సాధనాలు","आपके साधन")}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bridgeCards(role, lang).map(card => {
          const Icon = icons[card.page];
          return <AccessTile key={card.page} href={card.href} icon={<Icon className="h-5 w-5" aria-hidden />}
            label={card.title} description={card.description} />;
        })}
      </div>
    </section>
  );
}
