import type { WalletTrade } from "@/lib/coingecko/endpoints/wallet-trades";
import { sampleAddress, sampleSignature } from "@/tests/support/solana-samples";

// Small bodies shaped like the documented Coingecko onchain responses (docs.coingecko.com).

const SWAP_TIME = "2026-12-08T12:00:30.000Z";
export const SWAP_TIMESTAMP = Date.parse(SWAP_TIME) / 1000;

export function walletTrade(overrides: Partial<WalletTrade> = {}): WalletTrade {
  return {
    id: "trade-1",
    txHash: sampleSignature(1),
    poolAddress: sampleAddress(10),
    poolDex: "orca",
    blockNumber: 400_000_000,
    blockTimestamp: SWAP_TIME,
    timestamp: SWAP_TIMESTAMP,
    txFromAddress: sampleAddress(99),
    kind: "buy",
    fromTokenAddress: sampleAddress(20),
    toTokenAddress: sampleAddress(21),
    fromTokenAmount: "100",
    toTokenAmount: "49",
    priceFromInUsd: "1.0001",
    priceToInUsd: "2.04",
    volumeInUsd: "100",
    isAnomalous: false,
    ...overrides,
  };
}

export type TradeBody = {
  id: string;
  tx: string;
  pool: string;
  dex: string;
  kind: "buy" | "sell";
  from: string;
  to: string;
  fromAmount: string;
  toAmount: string;
  anomalous?: boolean;
  /** ISO time of the swap. Default: `SWAP_TIME`. */
  time?: string;
};

export function walletTradesBody(trades: TradeBody[], nextCursor: string | null) {
  return {
    data: trades.map((t) => ({
      id: t.id,
      type: "trade",
      attributes: {
        pool_address: t.pool,
        pool_dex: t.dex,
        block_number: 400_000_000,
        block_timestamp: t.time ?? SWAP_TIME,
        tx_hash: t.tx,
        tx_from_address: sampleAddress(99),
        kind: t.kind,
        from_token_address: t.from,
        to_token_address: t.to,
        from_token_amount: t.fromAmount,
        to_token_amount: t.toAmount,
        price_from_in_usd: "1",
        price_to_in_usd: "1",
        volume_in_usd: t.fromAmount,
        is_anomalous: t.anomalous ?? false,
      },
    })),
    meta: { next_cursor: nextCursor },
  };
}

type PoolSpec = { address: string; base: string; quote: string; reserve: string | null; name?: string };

/** `coinIds` maps a token address to its `coingecko_coin_id`. A token missing there has none, like a look-alike token. */
function poolItem(spec: PoolSpec) {
  const { address, base, quote, reserve: reserveInUsd } = spec;
  return {
    id: `solana_${address}`,
    type: "pool",
    attributes: {
      address,
      name: spec.name ?? "BASE / QUOTE",
      base_token_price_usd: "1",
      quote_token_price_usd: "1",
      reserve_in_usd: reserveInUsd,
      volume_usd: { h24: "1000" },
    },
    relationships: {
      base_token: { data: { id: `solana_${base}` } },
      quote_token: { data: { id: `solana_${quote}` } },
      dex: { data: { id: "orca" } },
    },
  };
}

/** The answer of a "pools of a token" endpoint: a list of pools and the tokens they name in `included`. */
export function poolListBody(pools: PoolSpec[], coinIds: Record<string, string>) {
  const tokens = [...new Set(pools.flatMap((pool) => [pool.base, pool.quote]))];
  return {
    data: pools.map(poolItem),
    included: [
      ...tokens.map((id) => ({
        id: `solana_${id}`,
        type: "token",
        attributes: {
          address: id,
          name: id.slice(0, 4),
          symbol: id.slice(0, 4),
          decimals: 6,
          coingecko_coin_id: coinIds[id] ?? null,
        },
      })),
      { id: "orca", type: "dex", attributes: { name: "Orca" } },
    ],
  };
}

/** `coinIds` as for `poolListBody`: a token missing there has no listed coin. */
export function poolBody(
  address: string,
  base: string,
  quote: string,
  reserveInUsd: string | null,
  coinIds: Record<string, string> = {},
) {
  const token = (id: string) => ({
    id: `solana_${id}`,
    type: "token",
    attributes: {
      address: id,
      name: id.slice(0, 4),
      symbol: id.slice(0, 4),
      decimals: 6,
      ...(coinIds[id] === undefined ? {} : { coingecko_coin_id: coinIds[id] }),
    },
  });
  return {
    data: {
      id: `solana_${address}`,
      type: "pool",
      attributes: {
        address,
        name: "BASE / QUOTE",
        base_token_price_usd: "1",
        quote_token_price_usd: "1",
        reserve_in_usd: reserveInUsd,
        volume_usd: { h24: "1000" },
      },
      relationships: {
        base_token: { data: { id: `solana_${base}` } },
        quote_token: { data: { id: `solana_${quote}` } },
        dex: { data: { id: "orca" } },
      },
    },
    included: [token(base), token(quote), { id: "orca", type: "dex", attributes: { name: "Orca" } }],
  };
}

const SECONDS_PER_MINUTE = 60;

/** A flat price over the requested window, newest candle first, as the OHLCV endpoints answer. */
export function ohlcvBody(price: number | null, beforeTimestamp: number, limit: number) {
  const list =
    price === null
      ? []
      : Array.from({ length: limit }, (_, i) => [
          beforeTimestamp - i * SECONDS_PER_MINUTE,
          price,
          price,
          price,
          price,
          1000,
        ]);
  return { data: { id: "ohlcv", type: "ohlcv_request_response", attributes: { ohlcv_list: list } } };
}

type RpcTokenBalance = { owner: string; mint: string; amount: string; decimals: number };

const rpcBalance = ({ owner, mint, amount, decimals }: RpcTokenBalance) => ({
  accountIndex: 1,
  owner,
  mint,
  uiTokenAmount: { amount, decimals },
});

export function rpcTransactionBody(
  fee: number | null,
  balances: { before: RpcTokenBalance[]; after: RpcTokenBalance[] } = { before: [], after: [] },
  signatures?: string[],
) {
  const meta = {
    fee,
    preTokenBalances: balances.before.map(rpcBalance),
    postTokenBalances: balances.after.map(rpcBalance),
  };
  const transaction = signatures === undefined ? {} : { transaction: { signatures } };
  return { jsonrpc: "2.0", id: 1, result: fee === null ? null : { slot: 1, blockTime: 1, meta, ...transaction } };
}

/** The `getAccountInfo` answer for a mint without the scaled UI extension: what most tokens are. */
export function plainMintBody() {
  return {
    jsonrpc: "2.0",
    id: 1,
    result: {
      context: { slot: 1 },
      value: {
        lamports: 1,
        owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        executable: false,
        rentEpoch: 0,
        space: 82,
        data: { program: "spl-token", space: 82, parsed: { type: "mint", info: { decimals: 6 } } },
      },
    },
  };
}
