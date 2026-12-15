import "server-only";
import { coingeckoProvenance, readTime } from "@/lib/coingecko/provenance";
import type { AppConfig } from "@/lib/config/config";
import type { Provenance } from "@/lib/shared/provenance";
import type { WalletReport } from "../schema/report-schema";

/**
 * Where the three kinds of figure of a report were read and when. Coingecko is read through the Next fetch cache, so its
 * time is when Coingecko sent the oldest answer the report used, and the newest one is given too: the wallet's trades
 * are one of the answers, so no swap of the report is newer than the newest read. The Solana RPC's fees are kept in the fee cache for
 * `SOLANA_FEE_CACHE_SECONDS`, so its time is when the oldest fee used was read (`solana`; `now` when none was read).
 * Angler is not cached: it was read while the report was built, which is `now`. In demo mode all three are the
 * recording time.
 */
export async function reportProvenance(
  config: AppConfig,
  now: Date,
  readAt: { coingecko: Date | null; coingeckoNewest: Date | null; solana: Date | null },
): Promise<WalletReport["provenance"]> {
  const onchain = `/onchain/networks/${config.coingecko.network}`;
  const read = async (
    source: string,
    endpoint: string,
    upstream: Date | null,
    cacheSeconds: number | null,
  ): Promise<Provenance> => ({
    source,
    endpoint,
    readAt: await readTime(config, now, upstream),
    mode: config.demoMode ? "demo" : "live",
    cacheSeconds: config.demoMode ? null : cacheSeconds,
  });
  return {
    coingecko: await coingeckoProvenance(
      config,
      {
        source: "wallet trades + pool OHLCV + pools",
        endpoint: `${onchain}/wallets/{wallet}/trades, ${onchain}/pools/{pool}/ohlcv/minute, ${onchain}/pools/{pool}`,
      },
      now,
      readAt.coingecko,
      readAt.coingeckoNewest,
    ),
    solana: await read(
      "RPC getTransaction",
      "getTransaction: meta.fee",
      readAt.solana,
      config.solanaRpc.feeCacheSeconds,
    ),
    angler: await read("news /v1/news", "/v1/news", null, null),
  };
}
