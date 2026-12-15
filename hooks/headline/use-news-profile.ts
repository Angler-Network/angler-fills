"use client";

import { useState } from "react";
import { solanaAddress } from "@/lib/config/address-list";
import { type NewsProfile, newsProfileSchema, profileUrl } from "@/lib/headline/schema/profile";
import { type QueryState, useApiQuery } from "../use-api-query";

export type NewsProfileRead = {
  state: QueryState<NewsProfile>;
  /** The tokens offered with their headlines of the last profile that loaded: they stay while another token's profile loads. Null before the first. */
  candidates: NewsProfile["candidates"] | null;
};

/** How many headlines the token has in the backtest window, by importance, and the same count for the tokens the form offers. */
export function useNewsProfile(token: string): NewsProfileRead {
  const state = useApiQuery(solanaAddress.safeParse(token).success ? profileUrl(token) : null, newsProfileSchema);
  const [candidates, setCandidates] = useState<NewsProfile["candidates"] | null>(null);
  if (state.status === "ready" && state.data.candidates !== candidates) setCandidates(state.data.candidates);
  return { state, candidates };
}
