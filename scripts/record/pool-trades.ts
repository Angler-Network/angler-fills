import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { coingeckoGet } from "../../lib/coingecko/client";
import { decimalString } from "../../lib/coingecko/decimal-string";
import { addressSegment, networkSegment } from "../../lib/coingecko/path";
import type { CoingeckoRequest } from "../../lib/coingecko/request";

export type PoolTradesArgs = {
  poolAddress: string;
  tradingPeriod?: "1d" | "7d" | "30d";
  minVolumeUsd?: number;
  includeAnomalous?: boolean;
  cursor?: string;
  perPage?: number;
};

export type PoolTrade = {
  txHash: string;
  txFromAddress: string;
  kind: "buy" | "sell";
  blockTimestamp: string;
  fromTokenAddress: string;
  toTokenAddress: string;
  fromTokenAmount: string;
  toTokenAmount: string;
  volumeInUsd: string | null;
  isAnomalous: boolean;
};

export type PoolTradesPage = { trades: PoolTrade[]; nextCursor: string | null };

export function poolTradesRequest(network: string, args: PoolTradesArgs): CoingeckoRequest {
  const pool = addressSegment(args.poolAddress, "/onchain/networks/{network}/pools/{pool}/trades");
  return {
    path: `/onchain/networks/${networkSegment(network)}/pools/${pool}/trades`,
    query: {
      trading_period: args.tradingPeriod,
      trade_volume_in_usd_greater_than: args.minVolumeUsd,
      include_anomalous: args.includeAnomalous,
      cursor: args.cursor,
      per_page: args.perPage,
    },
  };
}

export const poolTradesSchema = z
  .object({
    data: z.array(
      z.object({
        attributes: z.object({
          tx_hash: z.string(),
          tx_from_address: z.string(),
          kind: z.enum(["buy", "sell"]),
          block_timestamp: z.iso.datetime(),
          from_token_address: z.string(),
          to_token_address: z.string(),
          from_token_amount: decimalString,
          to_token_amount: decimalString,
          volume_in_usd: decimalString.nullable(),
          is_anomalous: z.boolean(),
        }),
      }),
    ),
    meta: z.object({ next_cursor: z.string().nullable() }).optional(),
  })
  .transform((body): PoolTradesPage => ({
    trades: body.data.map(({ attributes: a }) => ({
      txHash: a.tx_hash,
      txFromAddress: a.tx_from_address,
      kind: a.kind,
      blockTimestamp: a.block_timestamp,
      fromTokenAddress: a.from_token_address,
      toTokenAddress: a.to_token_address,
      fromTokenAmount: a.from_token_amount,
      toTokenAmount: a.to_token_amount,
      volumeInUsd: a.volume_in_usd,
      isAnomalous: a.is_anomalous,
    })),
    nextCursor: body.meta?.next_cursor ?? null,
  }));

export function getPoolTrades(args: PoolTradesArgs, config: AppConfig = getConfig()): Promise<PoolTradesPage> {
  return coingeckoGet(poolTradesRequest(config.coingecko.network, args), poolTradesSchema, config);
}
