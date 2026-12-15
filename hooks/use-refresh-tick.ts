"use client";

import { useEffect, useState } from "react";
import { MS_PER_SECOND } from "@/lib/shared/time";

/**
 * A count that goes up every `everySeconds` while the tab is visible, and when the tab comes back or gets focus after
 * that long. `null` never ticks. A hidden tab makes no request, so an open page that nobody looks at costs nothing.
 */
export function useRefreshTick(everySeconds: number | null): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (everySeconds === null) return;
    const everyMs = everySeconds * MS_PER_SECOND;
    let last = Date.now();
    const refresh = () => {
      last = Date.now();
      setTick((count) => count + 1);
    };
    const timer = setInterval(() => document.visibilityState === "visible" && refresh(), everyMs);
    const onReturn = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= everyMs) refresh();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [everySeconds]);
  return tick;
}
