import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";
import { newsArticleSchema } from "@/lib/angler/news/article";
import { provenanceSchema } from "@/lib/shared/provenance";
import { priceScaledUiSchema } from "@/lib/solana/scaled-ui/scaled-unit";
import { quoteCheckSchema } from "../quote-check/quote-check-schema";
import { ruleLockSchema } from "../rule-lock/schema";
import { backtestResultSchema } from "./result-schema";
import { ruleSchema } from "./rule";
import { lateEntrySchema } from "../study/late-entry-schema";
import { studySchema, tradeChartsSchema } from "../study/schema";
import { byPublisherSchema } from "../study/publisher-schema";
import { receivedWithinSchema } from "../study/received-within";
import { timelineStepSchema, timelineSummarySchema } from "../timeline/schema";
import { HOLDING_MINUTES_MAX, IMPORTANCE_MAX, IMPORTANCE_MIN, KEYWORD_MAX_LENGTH, type Rule } from "../types";

// Query and answer of our own /api/headline/backtest route. The server builds the answer, the browser parses it with the same schema.

const BACKTEST_PATH = "/api/headline/backtest";

/** Digits only, checked before the number is made: `Number("")` is 0 and `Number("0x10")` is 16. */
export const digits = z
  .string()
  .regex(/^\d+$/, "must be whole digits only")
  .transform((text) => Number(text));

/** The rule as the query string carries it: text. `ruleSchema` then checks the numbers and the limits. */
export const backtestQuerySchema = z
  .object({
    token: solanaAddress.describe("Mint address of the Solana token to trade."),
    side: z.enum(["buy", "sell"]).default("buy").describe("Direction of the order. Default buy."),
    minImportance: digits.describe(
      `Smallest Angler news importance that triggers the rule: a whole number from ${IMPORTANCE_MIN} to ${IMPORTANCE_MAX}.`,
    ),
    keyword: z
      .string()
      .default("")
      .describe(
        `Only headlines that contain this word trigger the rule. At most ${KEYWORD_MAX_LENGTH} characters. Empty: any headline.`,
      ),
    sizeUsd: z.string().describe("Size of one trade, USD, a decimal string above 0."),
    holdingMinutes: digits.describe(
      `Minutes between the entry and the exit: a whole number from 1 to ${HOLDING_MINUTES_MAX}.`,
    ),
    maxCostBps: z
      .string()
      .describe(
        "A trade whose estimated round-trip cost is above this is blocked. Basis points, a decimal string at or above 0.",
      ),
  })
  .pipe(ruleSchema);

/** The rule as a query string, with the route's own names: the backtest route and the page's link read the same text. */
export function ruleQuery(rule: Rule): URLSearchParams {
  const { token, side, minImportance, keyword, sizeUsd, holdingMinutes, maxCostBps } = rule;
  return new URLSearchParams({
    token,
    side,
    minImportance: String(minImportance),
    keyword,
    sizeUsd,
    holdingMinutes: String(holdingMinutes),
    maxCostBps,
  });
}

export function backtestUrl(rule: Rule): string {
  return `${BACKTEST_PATH}?${ruleQuery(rule)}`;
}

const article = newsArticleSchema.omit({ id: true }).extend({ importanceScore: z.number() });

export type Article = z.infer<typeof article>;

export const backtestResponseSchema = z.object({
  /** Coingecko: the pool, its liquidity and the minute candles, with their read time. In demo mode: when the fixtures were recorded. */
  provenance: provenanceSchema,
  /** Coingecko: the token's pools answer alone, which holds the pool liquidity ("today's value"). Its time is the pool figure's. */
  poolProvenance: provenanceSchema,
  /** Angler: the news the rule ran on. */
  newsProvenance: provenanceSchema,
  token: z.object({
    address: z.string(),
    symbol: z.string(),
    /** The name of the listed coin the news is matched on. Null when Coingecko links the token to no coin. */
    coinName: z.string().nullable(),
    /** Set for a tokenized stock: the company whose equity entity the news is matched on. The page marks the result Experimental. */
    stock: z.object({ ticker: z.string(), company: z.string() }).nullable(),
  }),
  pool: z.object({
    address: z.string(),
    name: z.string(),
    dex: z.string().nullable(),
    /** Set when no pool had a listed coin on the other side and the first one was taken. */
    notice: z.string().nullable(),
    /** Buys and sells in the last 24 hours: why this pool was taken, the most active listed one. Null when Coingecko sends none. */
    transactionsH24: z.number().int().nullable(),
    /** Set for a scaled UI amount token: the unit of the prices shown and the multiplier behind it. */
    scaledUi: priceScaledUiSchema.optional(),
  }),
  /**
   * The pool whose reserve the pool model prices a swap on, when there is no live quote: the deepest credible pool of
   * the token, not the busiest one that gives the candles. `method` says how it was chosen.
   */
  costPool: z.object({
    address: z.string(),
    name: z.string(),
    dex: z.string().nullable(),
    /** Today's `reserve_in_usd`. */
    reserveInUsd: z.string(),
    chosenAs: z.enum(["deepest", "main"]),
    method: z.string(),
  }),
  news: z.object({
    /** The window the news was asked for. */
    from: z.string(),
    to: z.string(),
    /** The oldest time the news pages cover. */
    coveredFrom: z.string(),
    truncated: z.boolean(),
    /** Items Angler returned for the token's symbol (a tokenized stock: its company's name), before the name check. */
    fetched: z.number().int(),
    /** Items that name the token's coin (the name check), whatever Angler scored them. A tokenized stock: items tagged with its ticker as an equity whose headline names the company or the ticker. */
    named: z.number().int(),
    /** Linked items the rule's keyword left out of `matched`. */
    keywordExcluded: z.number().int(),
    /** The importance Angler was asked for: the rule's minimum live, the recording's in demo mode. */
    askedMinImportance: z.number().int(),
    /** Pages of 200 items the read was allowed (`HEADLINE_NEWS_MAX_PAGES`). */
    pageLimit: z.number().int(),
    /** Angler's score of the coin (0 to 1) an item needs to count: `HEADLINE_MIN_COIN_CONFIDENCE`, or for a tokenized stock the score of its equity entity: `HEADLINE_MIN_EQUITY_CONFIDENCE`. */
    minCoinConfidence: z.number(),
    /** Items linked to the coin: named, and scored at `minCoinConfidence` or more. The engine runs on these. */
    matched: z.number().int(),
    /** Of those, the items ingested before the oldest candle: counted here, not run. The engine ran on `matched - beforeCandles`. */
    beforeCandles: z.number().int(),
    /** Why there is no news, when there is none to read. */
    unavailable: z.string().nullable(),
    /** The highest importance among the items the engine could run (ingested inside the candle span). Null with none. */
    highestImportance: z.number().nullable(),
  }),
  candles: z.object({
    /** Unix seconds of the oldest candle read. Null when there is none. */
    coveredFrom: z.number().int().nullable(),
    /** Unix seconds of the newest candle read. Null when there is none. */
    coveredTo: z.number().int().nullable(),
    count: z.number().int(),
    /** Windows of minute candles the headlines need, and how many the call budget let the run read (the newest). */
    windows: z.object({ planned: z.number().int(), read: z.number().int() }),
  }),
  sol: z
    .object({ priceUsd: z.string(), candleTime: z.number().int(), poolName: z.string(), poolAddress: z.string() })
    .nullable(),
  networkFeeLamports: z.number().int(),
  /** Under this many taken trades the page shows no net PnL or hit rate (`HEADLINE_MIN_TRADES`). */
  minTrades: z.number().int(),
  /** Set when the rule listed no trade: the minimum importance that gives trades. Null otherwise, and when none does. */
  suggestion: z.object({ minImportance: z.number().int(), trades: z.number().int().nullable() }).nullable(),
  /** The move of the price after the headlines of the rule, by importance, and its average path. */
  study: studySchema,
  /** Every priced trade again with the entry `HEADLINE_LATE_ENTRY_MINUTES` later and the same exit: gross moves only. */
  lateEntry: lateEntrySchema,
  /** The median gross move with each article domain left out in turn. Historical; the trades and totals do not change. */
  byPublisher: byPublisherSchema,
  /** The median gross move of the priced headlines, kept by how soon Angler received them after publication. Analysis only. */
  receivedWithin: receivedWithinSchema,
  /** The candles round each trade that has an entry price, by news id, for the chart of an open row. */
  tradeCharts: tradeChartsSchema,
  /** The article of each trade, by news id. */
  articles: z.record(z.string(), article),
  /** The timeline of each priced trade that has a chart (`HEADLINE_MAX_TRADE_CHARTS`, newest first), by news id: the publisher's time, when Angler received the item, and the entry, each priced from the pool's candles. */
  timelines: z.record(z.string(), z.array(timelineStepSchema)),
  /** The medians of those timelines: how long each step took and how much of the move was already in the price. */
  timelineSummary: timelineSummarySchema,
  result: backtestResultSchema,
  /** Today's Jupiter quote for one swap of the rule, next to the pool model's estimate of one swap. When it is read, every trade pays its cost (`estimate.impactSource`). */
  quoteCheck: quoteCheckSchema,
  /** The rule, hashed and written to a Solana memo before the result was built; or why it was not. */
  lock: ruleLockSchema,
});

export type BacktestResponse = z.infer<typeof backtestResponseSchema>;

/** A backtest as the engine builds it, before the route adds the lock of its rule. */
export type BuiltBacktest = Omit<BacktestResponse, "lock">;
