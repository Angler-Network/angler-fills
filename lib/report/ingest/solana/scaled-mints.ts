import "server-only";
import type { AppConfig } from "@/lib/config/config";
import { mapLimit } from "@/lib/shared/async/map-limit";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { getMintInfo, NotAMintError } from "@/lib/solana/mint";
import type { ScaledUi } from "@/lib/solana/scaled-ui/scaled-ui";
import { type FeeReadBudget, noteRpcRead, rpcGate } from "@/lib/solana/transaction/transaction-fee";

export type ScaledMints = {
  /** The traded tokens that carry the scaled UI amount extension. */
  scaled: ReadonlyMap<string, ScaledUi>;
  /**
   * The tokens whose mint could not be read, after the tries of the report's budget. Their swaps are not priced: the
   * unit of their amounts is not known, and a later report reads them again.
   */
  notRead: ReadonlySet<string>;
};

const NO_SCALED_MINTS: ScaledMints = { scaled: new Map(), notRead: new Set() };

/** Only finished reads are kept: a mint that was not read is read again by the next report. */
let mintCache: TtlCache<ScaledUi | null> | undefined;

/** The extension of one mint (null for a mint without it), or null when the RPC did not serve it in the report's budget. */
async function readScaledUi(
  mint: string,
  config: AppConfig,
  budget: FeeReadBudget,
): Promise<ScaledUi | null | "failed"> {
  const { retries, tryTimeoutMs } = config.solanaRpc;
  const calls = rpcGate(config);
  for (let tried = 0; tried <= retries; tried++) {
    if (budget.exhausted || !(await calls.enter(budget.deadlineMs - Date.now()))) break;
    try {
      const { scaledUi } = await getMintInfo(mint, { ...config, upstreamTimeoutMs: tryTimeoutMs });
      calls.served();
      noteRpcRead(config, budget, true);
      return scaledUi;
    } catch (error) {
      // The RPC answered that the account is no mint: another try gives the same.
      if (error instanceof NotAMintError) {
        calls.served();
        noteRpcRead(config, budget, true);
        return "failed";
      }
      calls.limited();
    }
  }
  noteRpcRead(config, budget, false);
  return "failed";
}

/**
 * The traded tokens that carry a Token-2022 scaled UI amount extension, read from their mints, each once per report and
 * kept for `SCALED_UI_CACHE_SECONDS` across reports. The quote assets (SOL and the stablecoins) are known to have none.
 * The reads go through the same gate as the fee reads, so a limited RPC is not hit by both. A mint that cannot be read
 * in the budget is listed as not read, never left out silently. Demo mode reads nothing from the network, so the
 * recorded wallet has no scaled token.
 */
export async function readScaledMints(
  addresses: Iterable<string>,
  config: AppConfig,
  budget: FeeReadBudget,
): Promise<ScaledMints> {
  if (config.demoMode) return NO_SCALED_MINTS;
  const quoteAssets = new Set(config.quoteAssetAddresses);
  const mints = [...new Set(addresses)].filter((mint) => !quoteAssets.has(mint));
  const { report, scaledUi } = config;
  mintCache ??= new TtlCache<ScaledUi | null>(
    scaledUi.cacheSeconds * MS_PER_SECOND,
    0,
    report.maxTrades * report.cacheMaxWallets,
  );
  const cache = mintCache;
  const found = await mapLimit(mints, config.solanaRpc.concurrency, async (mint) => {
    const kept = cache.peek(mint);
    if (kept !== undefined) return await kept;
    const read = await readScaledUi(mint, config, budget);
    if (read !== "failed") await cache.get(mint, () => Promise.resolve(read));
    return read;
  });
  const scaled = new Map<string, ScaledUi>();
  const notRead = new Set<string>();
  mints.forEach((mint, index) => {
    const result = found[index];
    if (result === "failed") notRead.add(mint);
    else if (result) scaled.set(mint, result);
  });
  return { scaled, notRead };
}
