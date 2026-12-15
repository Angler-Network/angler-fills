import "server-only";
import { describeError } from "@/lib/api/errors/describe-error";
import type { AppConfig } from "@/lib/config/config";
import { cachedBacktest, peekBacktest } from "@/lib/headline/ingest/backtest/backtest-cache";
import { keptChipCounts, offeredTokens, readNewsProfile } from "@/lib/headline/ingest/news-profile";
import { stockOfMint } from "@/lib/headline/stocks";
import { mapLimit } from "@/lib/shared/async/map-limit";
import type { Provenance } from "@/lib/shared/provenance";
import { poolRuleOf } from "@/lib/spot/env";
import { readTokenPools } from "@/lib/spot/read";
import { defaultRule } from "./default-rule";
import { type LatestHeadline, latestHeadline, type MarketRow, marketRowOf } from "./market-row";

/**
 * The latest headline of a token, from its default rule's backtest. Live mode takes only a backtest already kept (the
 * chips are warmed at start), so the landing never starts one; demo mode reads the recording.
 */
async function latestOf(token: string, config: AppConfig): Promise<LatestHeadline | null> {
  const rule = { ...defaultRule(config), token };
  const kept = config.demoMode ? cachedBacktest(rule, config) : peekBacktest(rule);
  if (kept === undefined) return null;
  return latestHeadline((await kept).articles);
}

type ReadRow = { row: MarketRow | null; provenance: Provenance };

async function rowOf(token: string, counts: Map<string, number>, config: AppConfig): Promise<ReadRow> {
  const [answer, latest] = await Promise.all([
    readTokenPools(token, config),
    latestOf(token, config).catch(() => null),
  ]);
  const stock = stockOfMint(config.headline.tokenizedStocks, token) !== undefined;
  const row = marketRowOf(
    { address: token, stock, headlines: counts.get(token) ?? null, latest },
    answer.pools,
    poolRuleOf(config.spot),
  );
  return { row, provenance: answer.provenance };
}

export type Markets = {
  rows: MarketRow[];
  /** The pools read of the first row: where the prices come from and when they were read. Null with no row. */
  provenance: Provenance | null;
};

/**
 * The tokens the app offers, with their main pool's price, 24 hour change and liquidity, their headline count and their
 * latest headline. Pools come through the Coingecko cache the spot screen reads; counts and headlines are only what the
 * chips and the backtests already keep. A token that cannot be read is left out.
 */
export async function readMarkets(config: AppConfig): Promise<Markets> {
  const tokens = await offeredTokens(config);
  // Demo mode reads the counts from the recording; live mode shows the counts the warm-up and the chips keep.
  const [first] = tokens;
  if (config.demoMode && first !== undefined) await readNewsProfile(first, config).catch(() => undefined);
  const counts = await keptChipCounts(tokens);
  const reads = await mapLimit(tokens, config.headline.chipConcurrency, (token) =>
    rowOf(token, counts, config).catch((error: unknown) => {
      console.error("a landing market row failed:", describeError(error));
      return null;
    }),
  );
  const read = reads.flatMap((entry) => (entry?.row == null ? [] : [{ row: entry.row, provenance: entry.provenance }]));
  return { rows: read.map(({ row }) => row), provenance: read[0]?.provenance ?? null };
}
