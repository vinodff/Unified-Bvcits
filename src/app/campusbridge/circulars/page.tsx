import { Suspense } from "react";
import { CircularsScreen } from "@/frontend/components/campusbridge/circulars";

export default function CircularsPage() {
  return (
    <Suspense>
      <CircularsScreen />
    </Suspense>
  );
}
