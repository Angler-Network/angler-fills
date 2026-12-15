"use client";

import { useEffect, useState } from "react";
import { type PoolsAnswer, poolsResponseSchema, SEARCH_MIN_LENGTH, searchUrl } from "@/lib/spot/api";
import { type QueryState, useApiQuery } from "../use-api-query";

const SEARCH_DEBOUNCE_MS = 300;

export type TokenSearch = {
  text: string;
  setText: (text: string) => void;
  results: QueryState<PoolsAnswer>;
};

/** Coingecko pool search for what the user types, asked 300 ms after the last key. */
export function useTokenSearch(): TokenSearch {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const ready = text.trim().length >= SEARCH_MIN_LENGTH && query.length >= SEARCH_MIN_LENGTH;
  const results = useApiQuery(ready ? searchUrl(query) : null, poolsResponseSchema);
  return { text, setText, results };
}
