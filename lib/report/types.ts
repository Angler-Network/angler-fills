// Input types of the report math. They do not depend on Coingecko schemas: a mapper converts responses to them.
// Every amount and price is a decimal string. Amounts are in token units (decimals applied), not base units.

type TokenAmount = {
  address: string;
  amount: string;
};

export type Swap = {
  txSignature: string;
  poolAddress: string;
  dex: string;
  /** Unix seconds. */
  timestamp: number;
  sold: TokenAmount;
  bought: TokenAmount;
  /**
   * USD prices the swap itself executed at, as Coingecko reports them. Shown next to the row only.
   * The cost math never reads them: using them as the benchmark would make every swap look free.
   */
  executedSoldPriceUsd: string | null;
  executedBoughtPriceUsd: string | null;
  /** Integer lamports from the transaction (`meta.fee`), or null when the transaction could not be read. */
  networkFeeLamports: string | null;
  /**
   * `networkFeeLamports` as the base fee (5000 lamports per signature) and the priority fee (the rest), integer
   * lamports. Null when the fee or the transaction's signatures could not be read: the split is not guessed.
   */
  networkFeeParts: NetworkFeeParts | null;
  /** The lamports are null because the RPC rate limited the reads, not because the transaction is missing. */
  networkFeeRpcLimited: boolean;
  /**
   * True for the second and later swaps of one transaction (a route through several pools). The transaction paid
   * its fee once, so only its first swap adds the fee to its cost. The others show the lamports and add nothing.
   */
  networkFeeCountedOnAnotherSwap: boolean;
  /** One entry for each side that is a token whose wallets show the raw amount times a multiplier (Token-2022 scaled UI amount). */
  scaledUi?: SwapScaledUi[];
};

export type NetworkFeeParts = { baseLamports: string; priorityLamports: string };

/** How the amounts and prices of one scaled token of a swap relate to what the wallet showed. */
export type SwapScaledUi = { mint: string } & (
  | {
      /**
       * `converted`: the transaction's balance change shows Coingecko reported raw amounts and prices; they are shown as
       * amount x multiplier and price / multiplier.
       * `converted_assumed`: the transaction could not settle the unit (a route that returns to the same token nets to
       * zero), so Coingecko's amounts are taken as raw, as most of its pools report them, and converted the same way.
       * `already_ui`: the transaction shows Coingecko reported the wallet's units already, so nothing was changed.
       */
      unit: "converted" | "converted_assumed" | "already_ui";
      /** The multiplier in force at the swap's time, as the mint says. */
      multiplier: string;
      /** When the mint's `scaledUiAmountConfig` was read: the source of the multiplier. */
      readAt: string;
      /** `as_read`: the mint keeps no history, so the multiplier is the one read today and may differ at the swap's time. */
      basis: "in_force" | "as_read";
    }
  /** The mint could not be read, so the swap keeps Coingecko's units whatever they are. */
  | { unit: "not_read" }
);

/** One minute OHLCV candle in USD. `timestamp` is unix seconds of the minute's start. */
export type MinuteCandle = {
  timestamp: number;
  open: string;
  high: string;
  low: string;
  close: string;
};

/** The pool whose minute candles price SOL for the network fee. */
export type SolPool = {
  address: string;
  name: string;
};

/** What the report needs to price one swap besides the swap itself. */
export type SwapMarketData = {
  soldCandles: readonly MinuteCandle[];
  boughtCandles: readonly MinuteCandle[];
  /** Minute candles of the SOL side of `solPool` (not of the traded pool), for the network fee. */
  solCandles: readonly MinuteCandle[];
  /** Null when no pool qualified, or when the swap needed no SOL price. Then `solCandles` is empty. */
  solPool: SolPool | null;
  /** Current reserve of the pool, not its reserve at the swap's time. Null when unknown. */
  poolLiquidityUsd: string | null;
  /** The two tokens of the swap's pool with the symbol Coingecko gives them (the address when it gives none). Empty without the pool. */
  poolTokens: readonly { address: string; symbol: string }[];
};
