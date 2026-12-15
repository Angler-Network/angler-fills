import type Decimal from "decimal.js";
import type { Pool, PoolToken } from "@/lib/coingecko/endpoints/pool";
import { parseDecimal } from "../money";
import type { SolPool } from "../../report/types";

type Candidate = { pool: Pool; reserve: Decimal };

function otherToken(pool: Pool, solMint: string): PoolToken | null {
  if (pool.baseToken.address === solMint) return pool.quoteToken;
  if (pool.quoteToken.address === solMint) return pool.baseToken;
  return null;
}

/** Highest reserve first. A tie goes to the lower address, so the same list always gives the same order. */
function byReserve(a: Candidate, b: Candidate): number {
  const order = b.reserve.comparedTo(a.reserve);
  if (order !== 0) return order;
  return a.pool.address < b.pool.address ? -1 : 1;
}

/**
 * The pools that can price SOL for the network fee, best first. They come from the one page of the SOL token's
 * pools that Coingecko returns: the pools whose other token is a quote asset (not SOL) that Coingecko links to a
 * listed coin, ranked by `reserve_in_usd`. The token's "most liquid pool" can be the pool of a look-alike token with
 * a huge reserve and no listed coin, which is why the ranking does not trust the page's own order.
 */
export function rankSolFeePools(pools: readonly Pool[], solMint: string, quoteAssets: readonly string[]): SolPool[] {
  const quotes = new Set(quoteAssets);
  const candidates: Candidate[] = [];
  for (const pool of pools) {
    const other = otherToken(pool, solMint);
    if (other === null || other.address === solMint || !quotes.has(other.address)) continue;
    if (other.coingeckoCoinId === undefined || pool.reserveInUsd === null) continue;
    candidates.push({ pool, reserve: parseDecimal(pool.reserveInUsd) });
  }
  return candidates.sort(byReserve).map(({ pool }) => ({ address: pool.address, name: pool.name }));
}
