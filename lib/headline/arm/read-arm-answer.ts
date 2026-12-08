import { type ArmAnswer, armAnswerSchema } from "@/lib/headline/arm/api";
import { readApiJson } from "@/lib/api/read-json";

const NEWS_FAILED = "Could not read the news.";
const NEWS_UNREADABLE = "The news came back in a format this app does not understand.";

/** GETs the poll or replay route and validates the answer. */
export async function readArmAnswer(url: string, signal: AbortSignal): Promise<ArmAnswer> {
  const response = await fetch(url, { signal });
  const parsed = armAnswerSchema.safeParse(await readApiJson(response, NEWS_FAILED));
  if (!parsed.success) throw new Error(NEWS_UNREADABLE);
  return parsed.data;
}
