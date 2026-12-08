import "server-only";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config";
import { coingeckoGet } from "./client";
import { solanaSignatureSchema } from "@/lib/solana/signature";
import { decimalString } from "./decimal-string";
import { addressSegment, networkSegment } from "./path";
import type { CoingeckoRequest } from "./request";

export type WalletTradesArgs = {
  address: string;
  /** `from` and `to` go together and are at most 30 days apart. ISO `YYYY-MM-DDTHH:MM` (UTC) or unix seconds. */
  from?: string;
  to?: string;
  token?: string;
  includeAnomalous?: boolean;
  cursor?: string;
  perPage?: number;
};

export type WalletTrade = {
  id: string;
  txHash: string;
  poolAddress: string;
  poolDex: string;
  blockNumber: number;
  /** ISO time from Coingecko. */
  blockTimestamp: string;
  /** Same instant, unix seconds. */
  timestamp: number;
  txFromAddress: string;
  kind: "buy" | "sell";
  fromTokenAddress: string;
  toTokenAddress: string;
  fromTokenAmount: string;
  toTokenAmount: string;
  /** Executed prices reported by Coingecko. Shown, never used as the market benchmark. */
  priceFromInUsd: string | null;
  priceToInUsd: string | null;
  volumeInUsd: string | null;
  isAnomalous: boolean;
};

export type WalletTradesPage = { trades: WalletTrade[]; nextCursor: string | null };

const MS_PER_SECOND = 1000;
const WALLET_TRADES_ENDPOINT = "/onchain/networks/{network}/wallets/{address}/trades";

export function walletTradesRequest(network: string, args: WalletTradesArgs): CoingeckoRequest {
  const wallet = addressSegment(args.address, WALLET_TRADES_ENDPOINT);
  return {
    path: `/onchain/networks/${networkSegment(network)}/wallets/${wallet}/trades`,
    query: {
      from: args.from,
      to: args.to,
      token: args.token,
      include_anomalous: args.includeAnomalous,
      cursor: args.cursor,
      per_page: args.perPage,
    },
  };
}

export const walletTradesSchema = z
  .object({
    data: z.array(
      z.object({
        id: z.string(),
        attributes: z.object({
          pool_address: z.string(),
          pool_dex: z.string(),
          block_number: z.number().int(),
          block_timestamp: z.iso.datetime(),
          tx_hash: solanaSignatureSchema,
          tx_from_address: z.string(),
          kind: z.enum(["buy", "sell"]),
          from_token_address: z.string(),
          to_token_address: z.string(),
          from_token_amount: decimalString,
          to_token_amount: decimalString,
          price_from_in_usd: decimalString.nullable(),
          price_to_in_usd: decimalString.nullable(),
          volume_in_usd: decimalString.nullable(),
          is_anomalous: z.boolean(),
        }),
      }),
    ),
    meta: z.object({ next_cursor: z.string().nullable() }),
  })
  .transform((body): WalletTradesPage => ({
    trades: body.data.map(({ id, attributes: a }) => ({
      id,
      txHash: a.tx_hash,
      poolAddress: a.pool_address,
      poolDex: a.pool_dex,
      blockNumber: a.block_number,
      blockTimestamp: a.block_timestamp,
      timestamp: Math.floor(Date.parse(a.block_timestamp) / MS_PER_SECOND),
      txFromAddress: a.tx_from_address,
      kind: a.kind,
      fromTokenAddress: a.from_token_address,
      toTokenAddress: a.to_token_address,
      fromTokenAmount: a.from_token_amount,
      toTokenAmount: a.to_token_amount,
      priceFromInUsd: a.price_from_in_usd,
      priceToInUsd: a.price_to_in_usd,
      volumeInUsd: a.volume_in_usd,
      isAnomalous: a.is_anomalous,
    })),
    nextCursor: body.meta.next_cursor,
  }));

export function getWalletTrades(args: WalletTradesArgs, config: AppConfig = getConfig()): Promise<WalletTradesPage> {
  return coingeckoGet(walletTradesRequest(config.coingecko.network, args), walletTradesSchema, config);
}
