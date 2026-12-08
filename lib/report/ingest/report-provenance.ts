import "server-only";
import { coingeckoProvenance, readTime } from "@/lib/coingecko/provenance";
import type { AppConfig } from "@/lib/config";
import type { Provenance } from "@/lib/provenance";
import type { WalletReport } from "./report-schema";

/**
 * Where the three kinds of figure of a report were read and when. Coingecko is read through the Next fetch cache, so its
 * time is when Coingecko sent the oldest answer the report used (`upstreamReadAt`). The Solana RPC and Angler are not
 * cached: they were read while the report was built, which is `now`. In demo mode all three are the recording time.
 */
export async function reportProvenance(
  config: AppConfig,
  now: Date,
  upstreamReadAt: Date | null,
): Promise<WalletReport["provenance"]> {
  const onchain = `/onchain/networks/${config.coingecko.network}`;
  const uncached = async (source: string, endpoint: string): Promise<Provenance> => ({
    source,
    endpoint,
    readAt: await readTime(config, now),
    mode: config.demoMode ? "demo" : "live",
    cacheSeconds: null,
  });
  return {
    coingecko: await coingeckoProvenance(
      config,
      {
        source: "CG wallet trades + pool OHLCV + pools",
        endpoint: `${onchain}/wallets/{wallet}/trades, ${onchain}/pools/{pool}/ohlcv/minute, ${onchain}/pools/{pool}`,
      },
      now,
      upstreamReadAt,
    ),
    solana: await uncached("RPC getTransaction", "getTransaction: meta.fee"),
    angler: await uncached("news /v1/news", "/v1/news"),
  };
}
