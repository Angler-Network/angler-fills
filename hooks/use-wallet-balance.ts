"use client";

import { balanceAnswerSchema, balanceUrl, type BalanceAnswer } from "@/lib/swap/balance-api";
import { type QueryState, useApiQuery } from "./use-api-query";

const BALANCE_FAILED = "The balance could not be read.";

/** What the connected wallet holds of one token, from our own route. Idle with no wallet. A new `attempt` reads it again. */
export function useWalletBalance(owner: string | null, mint: string, attempt: number): QueryState<BalanceAnswer> {
  return useApiQuery(owner === null ? null : balanceUrl(owner, mint), balanceAnswerSchema, attempt, (body) =>
    typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
      ? body.error
      : BALANCE_FAILED,
  );
}
