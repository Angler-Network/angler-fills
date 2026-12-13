import type { MinuteCandle } from "@/lib/report/types";
import type { EdgeCheck } from "./edge";

export const IMPORTANCE_MIN = 0;
export const IMPORTANCE_MAX = 100;
/** Longest holding time of a rule. The candle windows of a backtest are sized for it, so a read does not depend on the rule's own holding time. */
export const HOLDING_MINUTES_MAX = 240;

/** The longest keyword a rule holds. */
export const KEYWORD_MAX_LENGTH = 40;

export type Side = "buy" | "sell";

/** A headline order. Amounts and limits are decimal strings; the news history is already limited to `token`. */
export type Rule = {
  /** Mint address of the token the rule trades. */
  token: string;
  /**
   * `buy` buys the token at the entry and sells it at the exit. `sell` sells it at the entry and buys the same amount
   * back at the exit: it earns when the price falls.
   */
  side: Side;
  /** A news item matches when its importance score is at or above this, 0 to 100. */
  minImportance: number;
  /** A news item also needs this text in its headline, any case. Empty: no filter. */
  keyword: string;
  sizeUsd: string;
  holdingMinutes: number;
  /** Highest estimated cost of the round trip (entry and exit) in bps of `sizeUsd`. */
  maxCostBps: string;
};

/** The parts of a rule the result offers to change in one click. */
export type RulePatch = Partial<Pick<Rule, "minImportance" | "maxCostBps" | "holdingMinutes" | "sizeUsd">>;

/** What the engine needs of one news item. The news client's item is mapped onto it. */
export type NewsInput = {
  id: string;
  /** Unix seconds when the app could have known the news. Never the publication time. */
  ingestedAt: number;
  importanceScore: number;
  /** The item reached the app too long after publication to trade on. */
  late: boolean;
};

export type Pool = {
  address: string;
  /** Today's `reserve_in_usd`: Coingecko gives no earlier value. Total of both sides of the pool. */
  liquidityUsd: string;
};

export type CostParams = {
  /** Lamports of the network fee of one swap (`NETWORK_FEE_ESTIMATE_LAMPORTS`). */
  networkFeeLamports: number;
  /** Coingecko USD price of SOL. Null when unknown: the network fee is then left out and the trade says so. */
  solPriceUsd: string | null;
  /**
   * The share of the size the entry swap costs in today's Jupiter quotes: the quote at the rule's size against a
   * reference quote of the same pair (`sizeCostShare`). Null when there is no quote: the impact is then the
   * constant-product model on the pool.
   */
  quotedImpact: string | null;
  /** The same for the exit swap, the other direction of the pair. Absent or null: the exit pays the entry's share. */
  quotedExitImpact?: string | null;
};

/** The inputs of the network fee alone. */
export type FeeParams = Omit<CostParams, "quotedImpact" | "quotedExitImpact">;

/** Where the impact of a swap comes from: today's live quote for the rule's size, or the constant-product model on the pool's reserve. */
export type ImpactSource = "quote" | "pool_model";

export type BacktestInput = {
  rule: Rule;
  news: readonly NewsInput[];
  pool: Pool;
  /** Pool minute candles, any order. */
  candles: readonly MinuteCandle[];
  cost: CostParams;
  /** `MARKET_PRICE_MAX_GAP_MINUTES`: the furthest a candle may open after the point it stands for. */
  maxGapMinutes: number;
  /** `HEADLINE_MIN_TRADES`: priced headlines the edge check needs. */
  edgeMinSample: number;
};

export type NetworkFee = {
  lamports: number;
  /** Null when no SOL price: the fee is not part of `totalUsd`. */
  usdPerLeg: string | null;
  solPriceUsd: string | null;
};

/** One swap of the round trip: the impact of `sizeUsd`. */
export type LegCost = {
  sizeUsd: string;
  /** The quote's share (`CostParams.quotedImpact`), else the pool model's 2 x size / (liquidity + 2 x size). */
  impactFraction: string;
  impactUsd: string;
};

/**
 * What the app knows before the trade, and the number the cost limit is checked against: both legs at the rule's size.
 * Estimated, not a fill. Every field is an input or a product of the inputs shown.
 */
export type CostEstimate = {
  sizeUsd: string;
  /** Today's pool liquidity, not the liquidity at the time of the news. */
  poolLiquidityUsd: string;
  liquidityAsOf: "today";
  /** Which figure the impact of both swaps is: the quote's (the exit at the entry's share) or the pool model's. */
  impactSource: ImpactSource;
  networkFee: NetworkFee;
  entry: LegCost;
  exit: LegCost;
  /** Both impacts and both network fees. */
  totalUsd: string;
  /** total / size x 10000. The gate. */
  estimatedCostBps: string;
  limitBps: string;
};

/**
 * The same estimate once the prices are known: the exit swaps about size x exit price / entry price, not the size.
 * `net = gross - totalUsd` holds with this cost.
 */
export type RealisedCost = {
  entry: LegCost;
  exit: LegCost;
  totalUsd: string;
  /** total / the rule's size x 10000. */
  totalBps: string;
};

export type PricePoint = {
  /** Unix seconds of the candle start. */
  candleTime: number;
  /** Close of that candle: the last price traded in its minute. */
  price: string;
};

type TradeStatus = "taken" | "blocked_by_cost" | "blocked_no_edge";

export type PricedTrade = {
  status: TradeStatus;
  newsId: string;
  ingestedAt: number;
  importanceScore: number;
  entry: PricePoint;
  exit: PricePoint;
  /** The return of the rule's side on its size: exit price / entry price - 1 for a buy, the opposite for a sell. */
  grossReturn: string;
  grossUsd: string;
  estimate: CostEstimate;
  realisedCost: RealisedCost;
  /** gross - realised cost. A blocked trade shows what it would have made; no total counts it. */
  netUsd: string;
  netReturn: string;
};

type MissingPoint = "entry" | "exit";

type NoPriceTrade = {
  status: "no_price";
  newsId: string;
  ingestedAt: number;
  importanceScore: number;
  missing: MissingPoint;
  /** Present when the entry candle was found and only the exit is missing. */
  entry: PricePoint | null;
};

type SkippedLateTrade = {
  status: "skipped_late";
  newsId: string;
  ingestedAt: number;
  importanceScore: number;
};

export type SkippedOverlapTrade = {
  status: "skipped_overlap";
  newsId: string;
  ingestedAt: number;
  importanceScore: number;
  /** The taken trade that was still open. */
  openTradeNewsId: string;
  /** Unix seconds when that trade closes. */
  openUntil: number;
};

export type TradeResult = PricedTrade | NoPriceTrade | SkippedLateTrade | SkippedOverlapTrade;

export type Totals = {
  /** Distinct news items given to the engine. */
  newsItems: number;
  /** Items repeating the id of an earlier item (the earliest ingest time stays). Not listed. */
  duplicateNews: number;
  /** Items under the rule's minimum importance. They are not listed. */
  belowImportance: number;
  taken: number;
  blockedByCost: number;
  /** Trades the edge check blocked: the rule's median move is below its cost. */
  blockedNoEdge: number;
  noPrice: number;
  skippedLate: number;
  skippedOverlap: number;
  grossPnlUsd: string;
  /** Realised cost of taken trades. */
  costUsd: string;
  /** gross - cost, over taken trades only. */
  netPnlUsd: string;
  /** Taken trades with a net return above zero. */
  winners: number;
  /** `winners` over taken trades. Null with no taken trade. */
  hitRate: string | null;
};

export type BacktestResult = {
  rule: Rule;
  pool: Pool;
  maxGapMinutes: number;
  /** One entry per matching news item, by ingest time, then id. */
  trades: TradeResult[];
  totals: Totals;
  /** The median move of the rule's headlines against its cost: the guard's second condition, read over the whole window. */
  edge: EdgeCheck;
};
