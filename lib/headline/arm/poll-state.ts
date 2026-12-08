import type { Provenance } from "@/lib/provenance";
import type { ArmAnswer } from "./api";

export type NewsPollState = {
  /** Client time of the last answer. Null before the first. */
  lastPollAt: number | null;
  /** The reason the last poll failed. Null when it worked. */
  error: string | null;
  /** The last answer's pages ran out before the window did: the news may be incomplete. */
  truncated: boolean;
  /** How many polls answered since the rule was armed. */
  polls: number;
  /** The time of arming, from the server: only news ingested at or after it can match. Null before the first poll. */
  after: string | null;
  /** Where and when news was last read. Null until a poll has read news: the first poll reads none. */
  read: Provenance | null;
};

export const NOT_POLLED: NewsPollState = {
  lastPollAt: null,
  error: null,
  truncated: false,
  polls: 0,
  after: null,
  read: null,
};

/** The state after an answer. The first answer's cursor is the time of arming; a poll that read no news keeps the last source. */
export function pollAnswered(
  previous: NewsPollState,
  answer: Pick<ArmAnswer, "cursor" | "truncated" | "provenance">,
  nowMs: number,
): NewsPollState {
  return {
    lastPollAt: nowMs,
    error: null,
    truncated: answer.truncated,
    polls: previous.polls + 1,
    after: previous.after ?? answer.cursor,
    read: answer.provenance ?? previous.read,
  };
}

/** A failed poll changes nothing but the reason: the count, the time of arming and the last source stay. */
export function pollFailed(previous: NewsPollState, message: string): NewsPollState {
  return { ...previous, error: message };
}
