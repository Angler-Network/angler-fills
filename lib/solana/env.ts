import type { z } from "zod";
import { nonNegativeInt, positiveInt, positiveIntMax } from "@/lib/env-parsers";

/** Upper bounds: a typo in the env must not turn one report into minutes of waiting or a flood on the RPC. */
const MAX_RPC_CONCURRENCY = 10;
const MAX_RPC_RETRIES = 8;
const MAX_RPC_RETRY_BASE_DELAY_MS = 10_000;
const MAX_RPC_READ_BUDGET_MS = 120_000;

export const solanaRpcEnvShape = {
  SOLANA_RPC_CONCURRENCY: positiveIntMax(MAX_RPC_CONCURRENCY),
  SOLANA_RPC_RETRIES: nonNegativeInt.max(MAX_RPC_RETRIES),
  SOLANA_RPC_RETRY_BASE_DELAY_MS: positiveIntMax(MAX_RPC_RETRY_BASE_DELAY_MS),
  SOLANA_RPC_READ_BUDGET_MS: positiveIntMax(MAX_RPC_READ_BUDGET_MS),
  SOLANA_FEE_CACHE_SECONDS: positiveInt,
};

export type SolanaRpcSettings = {
  /** Transactions read from the RPC at the same time when a report reads the network fees. */
  concurrency: number;
  /** Tries after the first one for a read the RPC rate limited or did not answer in time. */
  retries: number;
  /** Pause before the first retry. Each next retry waits twice as long, with jitter. */
  retryBaseDelayMs: number;
  /** All the fee reads of one report together: past it no new call starts and the swaps left show their fee as limited. */
  readBudgetMs: number;
  /** A transaction's fee never changes, so a read fee is kept this long. */
  feeCacheSeconds: number;
};

export function solanaRpcSettings(e: z.output<z.ZodObject<typeof solanaRpcEnvShape>>): SolanaRpcSettings {
  return {
    concurrency: e.SOLANA_RPC_CONCURRENCY,
    retries: e.SOLANA_RPC_RETRIES,
    retryBaseDelayMs: e.SOLANA_RPC_RETRY_BASE_DELAY_MS,
    readBudgetMs: e.SOLANA_RPC_READ_BUDGET_MS,
    feeCacheSeconds: e.SOLANA_FEE_CACHE_SECONDS,
  };
}
