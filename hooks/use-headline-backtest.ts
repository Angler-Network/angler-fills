"use client";

import { backtestResponseSchema, backtestUrl } from "@/lib/headline/api";
import type { BacktestResponse } from "@/lib/headline/api";
import type { Rule } from "@/lib/headline/types";
import { type QueryState, useApiQuery } from "./use-api-query";

/** The backtest of a rule, run by our own route. `null` means there is no rule to run yet. */
export function useHeadlineBacktest(rule: Rule | null): QueryState<BacktestResponse> {
  return useApiQuery(rule === null ? null : backtestUrl(rule), backtestResponseSchema);
}
