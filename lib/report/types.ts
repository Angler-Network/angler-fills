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
  /** The lamports are null because the RPC rate limited the reads, not because the transaction is missing. */
  networkFeeRpcLimited: boolean;
  /**
   * True for the second and later swaps of one transaction (a route through several pools). The transaction paid
   * its fee once, so only its first swap adds the fee to its cost. The others show the lamports and add nothing.
   */
  networkFeeCountedOnAnotherSwap: boolean;
};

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
};
