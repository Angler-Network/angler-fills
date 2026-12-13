/** How a headline reads by its importance: the labels Angler News and Angler Trade print for the same score. */
export type Severity = "breaking" | "important" | "notable";

/** Angler's own label thresholds, the same in News and Trade, so a headline reads alike in all three apps. */
const BREAKING_FROM = 80;
const IMPORTANT_FROM = 60;

export function severityOf(importance: number): Severity {
  if (importance >= BREAKING_FROM) return "breaking";
  if (importance >= IMPORTANT_FROM) return "important";
  return "notable";
}
