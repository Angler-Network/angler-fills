import { type ArmAnswer, armAnswerSchema } from "@/lib/headline/arm/api";
import { getApiJson } from "@/lib/api/read-json";

const NEWS_FAILED = "Could not read the news.";
const NEWS_UNREADABLE = "The news came back in a format this app does not understand.";

/** GETs the poll or replay route and validates the answer. */
export function readArmAnswer(url: string, signal: AbortSignal): Promise<ArmAnswer> {
  return getApiJson(url, armAnswerSchema, signal, { failed: NEWS_FAILED, unreadable: NEWS_UNREADABLE });
}
