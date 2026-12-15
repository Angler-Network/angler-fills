import { formatCount, formatRate, formatUsd } from "@/lib/shared/format";
import { parseDecimal } from "@/lib/shared/money";
import { shortAddress } from "@/lib/solana/tokens";
import { MS_PER_DAY } from "@/lib/shared/time";
import type { WalletReport } from "../../schema/report-schema";
import { formatUtcMinute } from "../../../shared/format-time";
import { tokenLabel } from "./token-label";
import type { PricedRow } from "../swaps/row-types";

type Pool = WalletReport["totals"]["byPool"][number];
type Symbols = WalletReport["tokenSymbols"];

/** The venue and the pool's short address: two pools of one venue stay apart. */
function poolName(pool: Pick<Pool, "dex" | "key">): string {
  return `${pool.dex} ${shortAddress(pool.key)}`;
}

/** The heading figure: what the wallet paid in all its priced swaps, or by how much it beat the market price. */
export function verdictHeadline(overall: WalletReport["totals"]["overall"]): string {
  if (overall.swaps === 0) return "No swap of this wallet could be priced";
  const cost = parseDecimal(overall.totalCost);
  return cost.lt(0)
    ? `This wallet beat the market price by ${formatUsd(cost.neg())}`
    : `This wallet paid ${formatUsd(cost)}`;
}

function windowDays(window: WalletReport["window"]): number {
  const span = Date.parse(`${window.to}:00Z`) - Date.parse(`${window.from}:00Z`);
  return Math.max(1, Math.round(span / MS_PER_DAY));
}

/** The rate, the amount it is a rate of, the window, and how many swaps the figures stand on. */
export function verdictBasis(report: Pick<WalletReport, "totals" | "counts" | "window">): string {
  const { overall } = report.totals;
  const counts = `${formatCount(report.counts.swaps, "swap")}, ${overall.swaps} with a market price`;
  if (overall.swaps === 0) return counts;
  return `${formatRate(overall.costBps)} of ${formatUsd(overall.valueIn)} traded in ${formatCount(windowDays(report.window), "day")} · ${counts}`;
}

function costOf(pools: readonly Pool[]) {
  return pools.reduce((sum, pool) => sum.plus(pool.totalCost), parseDecimal("0"));
}

/** The pools of the token that cost the wallet most among the tokens it traded in two pools or more, dearest rate first. */
function comparedPools(byPool: readonly Pool[]): Pool[] {
  const byToken = new Map<string, Pool[]>();
  for (const pool of byPool) {
    const pools = byToken.get(pool.token);
    if (pools === undefined) {
      byToken.set(pool.token, [pool]);
    } else {
      pools.push(pool);
    }
  }
  const several = [...byToken.values()].filter((pools) => pools.length > 1);
  const [largest] = several.sort((a, b) => costOf(b).cmp(costOf(a)));
  return largest?.sort((a, b) => parseDecimal(b.costBps).cmp(a.costBps)) ?? [];
}

/**
 * The same token across its pools, the dearest against the cheapest, with the figures of the "Cost by pool" block.
 * A wallet that never traded one token in two pools has nothing to compare, and the sentence says so.
 */
export function poolSentence(byPool: readonly Pool[], symbols: Symbols): string {
  const [worst, ...rest] = comparedPools(byPool);
  const best = rest.at(-1);
  if (worst === undefined || best === undefined) {
    const [only] = byPool;
    return byPool.length === 1 && only !== undefined
      ? `Every priced swap went through one pool, ${poolName(only)}, so there is no other pool to compare it with.`
      : "No token was swapped in more than one pool, so the pools cannot be compared.";
  }
  const name = (pool: Pool) => (worst.dex === best.dex ? poolName(pool) : pool.dex);
  return `${tokenLabel(worst.token, symbols)} cost ${formatRate(worst.costBps)} on ${name(worst)} (${formatCount(worst.swaps, "swap")}) against ${formatRate(best.costBps)} on ${name(best)} (${formatCount(best.swaps, "swap")}).`;
}

/** The costliest swap, in words. The page adds the link to its transaction. Null when no swap cost money. */
export function worstSwapSentence(row: PricedRow | null): string | null {
  if (row === null) return null;
  return `The most expensive swap cost ${formatUsd(row.totalCost)}, ${formatRate(row.costBps)} of ${formatUsd(row.valueIn)}, on ${row.swap.dex} at ${formatUtcMinute(row.swap.timestamp)}.`;
}
