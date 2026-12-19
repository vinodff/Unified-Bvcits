import { CircularWorkspace } from "../workspace";

export const dynamic = "force-dynamic";

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  return <CircularWorkspace view="history" id={(await searchParams).id} />;
}
