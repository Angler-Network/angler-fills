import { MS_PER_MINUTE } from "@/lib/shared/time";

/**
 * The one age rule for news: an article counts only while its age from the ingest is under `maxMinutes`. The gauge's
 * horizon is the span over which a news move is measured and counted done, so the "Am I late?" gauge and the latency tax
 * both use it: past it, whatever the price did is the trend and not the article.
 */
export function isPastNewsAge(ageMs: number, maxMinutes: number): boolean {
  return ageMs >= maxMinutes * MS_PER_MINUTE;
}
