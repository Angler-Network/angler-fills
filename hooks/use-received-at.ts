"use client";

import { useState } from "react";

/**
 * The browser time (ms) at which `answer` was first seen, read from the caller's ticking clock `now`: the moment its
 * age starts counting on this clock, to the tick.
 */
export function useReceivedAt(answer: unknown, now: number): number {
  const [seen, setSeen] = useState({ answer, at: now });
  if (seen.answer !== answer) setSeen({ answer, at: now });
  return seen.at;
}
