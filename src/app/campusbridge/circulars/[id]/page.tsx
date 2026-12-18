import { CircularDetail } from "@/frontend/components/campusbridge/circulars";

export default async function CircularPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CircularDetail id={id} />;
}
