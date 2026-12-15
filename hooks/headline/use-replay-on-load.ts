"use client";

import { useEffect, useRef } from "react";

/**
 * Replays one headline as soon as the page knows which one, and only once per page load: a link that asks for the
 * step-by-step replay costs one backtest and one replay. `newsId` is null until the backtest is read.
 */
export function useReplayOnLoad(newsId: string | null, replay: (newsId: string) => void): void {
  const started = useRef(false);
  useEffect(() => {
    if (newsId === null || started.current) return;
    started.current = true;
    replay(newsId);
  }, [newsId, replay]);
}
