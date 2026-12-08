import type { Tone } from "@/lib/headline/view/trade-row";

/** Green for a gain, red for a loss: the PnL colours, as on the report. */
export function toneClass(tone: Tone): string {
  return tone === "up" ? "text-app-up" : tone === "down" ? "text-app-down" : "text-app-ink";
}
