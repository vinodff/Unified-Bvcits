"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Other roles and the scheduler can update a circular while this page is open. */
export function CircularRefresh({ revision }: { revision: string }) {
  const router = useRouter();
  useEffect(() => {
    let request: AbortController | undefined;
    const canRefresh = () => !request?.signal.aborted && !document.hidden &&
      !document.querySelector("form[data-circular-action]");
    async function check() {
      if (request || !canRefresh()) return;
      request = new AbortController();
      const timeout = window.setTimeout(() => request?.abort(), 8000);
      try {
        const response = await fetch("/api/bridge/circulars?view=changes", {
          cache: "no-store", signal: request.signal,
        });
        if (response.status === 401 || response.status === 403) {
          if (canRefresh()) router.refresh();
          return;
        }
        if (!response.ok) return;
        const data: { revision?: string } = await response.json();
        if (data.revision && data.revision !== revision && canRefresh()) router.refresh();
      } catch {
        // A lost connection should leave the current copy readable until the next check.
      } finally {
        window.clearTimeout(timeout);
        request = undefined;
      }
    }
    const timer = window.setInterval(check, 10_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [revision, router]);
  return null;
}
