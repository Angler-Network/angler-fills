import "server-only";
import { z } from "zod";
import { coingeckoGet } from "@/lib/coingecko/client";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { planMinuteWindows } from "@/lib/coingecko/endpoints/ohlcv";
import { tokenPoolsRequest } from "@/lib/coingecko/endpoints/token-pools";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { readCandleWindows } from "@/lib/headline/ingest/candle-windows";
import { readTokenCoin } from "@/lib/headline/ingest/read-market";
import { timedGet } from "@/lib/headline/ingest/timed-get";
import { rpcCall } from "@/lib/solana/rpc";
import { tokenSide } from "@/lib/spot/pools/pools";
import { MS_PER_SECOND } from "@/lib/shared/time";
import type { OrderTimeline } from "./order-api";
import { buildTimeline, type StepTime } from "./timeline";

const SOURCE = {
  source: "token pools + pool OHLCV",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools, /pools/{pool}/ohlcv/minute",
};

type Query = {
  token: string;
  side: "buy" | "sell";
  published: number;
  received: number;
  matched?: number | undefined;
  sent?: number | undefined;
  signature?: string | undefined;
};

const blockTimeSchema = z.object({ blockTime: z.number().int().nullable() }).nullable();

/** The time the swap's block was made, from the chain: when it landed. Null when the RPC does not have it (yet). */
async function landedAtMs(signature: string, config: AppConfig): Promise<number | null> {
  try {
    const transaction = await rpcCall(
      "getTransaction",
      [signature, { encoding: "json", maxSupportedTransactionVersion: 0, commitment: "confirmed" }],
      blockTimeSchema,
      config,
    );
    return transaction?.blockTime == null ? null : transaction.blockTime * MS_PER_SECOND;
  } catch {
    return null;
  }
}

/**
 * The timeline of one triggered order. The publisher's and Angler's times come with the news, the match and the send
 * were recorded by the page when they happened, and the landing is the block time the chain gives for the signature.
 * Each moment is priced from the minute candles of the token's main pool, the pool the backtest reads; one candle
 * window per group of close moments.
 */
export async function readOrderTimeline(
  query: Query,
  config: AppConfig = getConfig(),
  now = new Date(),
): Promise<OrderTimeline> {
  const read = timedGet(
    (request, schema) => coingeckoGet(request, schema, config),
    tokenPoolsRequest(config.coingecko.network, { tokenAddress: query.token }).path,
  );
  const landed = query.signature === undefined ? null : await landedAtMs(query.signature, config);
  const times: StepTime[] = [
    { key: "published", atMs: query.published },
    { key: "received", atMs: query.received },
    { key: "matched", atMs: query.matched ?? null },
    { key: "sent", atMs: query.sent ?? null },
    { key: "landed", atMs: landed },
  ];
  const found = await readTokenCoin(query.token, config, read.get);
  const gap = config.marketPriceMaxGapMinutes;
  const seconds = times.flatMap(({ atMs }) => (atMs === null ? [] : [Math.floor(atMs / MS_PER_SECOND)]));
  // Demo mode recorded candles for the backtest's windows only, not for the moments of a replay.
  const candles =
    found === null || config.demoMode
      ? []
      : (
          await readCandleWindows(
            planMinuteWindows(seconds, gap),
            seconds.length,
            {
              poolAddress: found.pool.address,
              side: tokenSide(found.pool, found.token.address),
              network: config.coingecko.network,
              concurrency: config.headline.candleConcurrency,
            },
            read.get,
          )
        ).candles;
  return {
    steps: buildTimeline(times, candles, query.side, gap),
    pool: found === null ? null : { address: found.pool.address, name: found.pool.name },
    provenance: await coingeckoProvenance(config, SOURCE, now, read.times().oldest),
  };
}
