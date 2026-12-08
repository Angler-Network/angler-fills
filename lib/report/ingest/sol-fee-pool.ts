import type Decimal from "decimal.js";
import type { Pool, PoolToken } from "@/lib/coingecko/pool";
import { parseDecimal } from "../../money";
import type { SolPool } from "../types";

type Candidate = { pool: Pool; reserve: Decimal };

function otherToken(pool: Pool, solMint: string): PoolToken | null {
  if (pool.baseToken.address === solMint) return pool.quoteToken;
  if (pool.quoteToken.address === solMint) return pool.baseToken;
  return null;
}

/** A tie goes to the lower address, so the same list always gives the same pool. */
function beats(candidate: Candidate, best: Candidate | null): boolean {
  if (best === null) return true;
  const order = candidate.reserve.comparedTo(best.reserve);
  return order !== 0 ? order > 0 : candidate.pool.address < best.pool.address;
}

/**
 * The pool whose candles price SOL for the network fee: among the pools of the SOL token, the one with the
 * highest `reserve_in_usd` whose other token is a quote asset (not SOL) that Coingecko links to a listed coin.
 * The token's "most liquid pool" can be the pool of a look-alike token with a huge reserve and no listed coin.
 */
export function chooseSolFeePool(
  pools: readonly Pool[],
  solMint: string,
  quoteAssets: readonly string[],
): SolPool | null {
  const quotes = new Set(quoteAssets);
  let best: Candidate | null = null;
  for (const pool of pools) {
    const other = otherToken(pool, solMint);
    if (other === null || other.address === solMint || !quotes.has(other.address)) continue;
    if (other.coingeckoCoinId === undefined || pool.reserveInUsd === null) continue;
    const candidate = { pool, reserve: parseDecimal(pool.reserveInUsd) };
    if (beats(candidate, best)) best = candidate;
  }
  return best === null ? null : { address: best.pool.address, name: best.pool.name };
}
