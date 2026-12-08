import "server-only";
import type { AppConfig } from "@/lib/config";
import { mapLimit } from "@/lib/map-limit";
import { getMintInfo } from "@/lib/solana/mint";
import type { ScaledUi } from "@/lib/solana/scaled-ui";
import type { Swap } from "../types";

/**
 * The traded tokens that carry a Token-2022 scaled UI amount extension, read from their mints. The quote assets
 * (SOL and the stablecoins) are known to have none. A mint that cannot be read is left out: its swaps keep Coingecko's
 * units. Demo mode reads nothing from the network, so the recorded wallet has no scaled token.
 */
export async function readScaledMints(
  swaps: readonly Swap[],
  config: AppConfig,
): Promise<ReadonlyMap<string, ScaledUi>> {
  if (config.demoMode) return new Map();
  const quoteAssets = new Set(config.quoteAssetAddresses);
  const mints = [...new Set(swaps.flatMap((swap) => [swap.sold.address, swap.bought.address]))].filter(
    (mint) => !quoteAssets.has(mint),
  );
  const infos = await mapLimit(mints, config.report.concurrency, (mint) =>
    getMintInfo(mint, config).then(
      (info) => info.scaledUi,
      () => null,
    ),
  );
  return new Map(mints.flatMap((mint, index) => (infos[index] ? [[mint, infos[index]] as const] : [])));
}
