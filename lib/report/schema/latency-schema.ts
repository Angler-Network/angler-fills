import { z } from "zod";
import { newsArticleSchema } from "@/lib/angler/news/article";

// The `latency` block of GET /api/report/[wallet]. Every amount, price and sum is a decimal string.

const decimal = z.string();

const swapRef = z.object({
  txSignature: z.string(),
  poolAddress: z.string(),
  dex: z.string(),
  /** Unix seconds. */
  timestamp: z.number().int(),
});

/** The non-quote side of the swap: the token whose news is joined. `symbol` and `name` are as Coingecko names it. */
const tradedToken = z.object({
  address: z.string(),
  symbol: z.string(),
  name: z.string(),
  side: z.enum(["buy", "sell"]),
});

const article = newsArticleSchema.extend({
  /** Angler's own lag, `ingestedAt` minus `publishedAt`, in seconds. The cost counts from the publication, so it includes it. */
  ingestLagSeconds: decimal,
});

/** The first minute candle of the traded token that opens at or after `publishedAt`, at its open. */
const publication = z.object({ price: decimal, candleTimestamp: z.number().int() });

const withNews = { news: article, delaySeconds: decimal };

/** Why the news of a coin was not read: Angler limited the calls, the read failed, the demo has no recording of it, or the report's call budget was spent. */
const unreadReason = z.enum(["rate_limited", "failed", "not_recorded", "over_budget"]);

const entry = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("matched"),
    swap: swapRef,
    token: tradedToken,
    ...withNews,
    publication,
    /** Traded token amount of the swap: bought for a buy, sold for a sell. */
    amount: decimal,
    /** What the swap paid (buy) or received (sell) per token in USD, from its own amounts and the market price of the quote side. */
    fillPriceUsd: decimal,
    /** Positive: the delay cost the wallet money. Negative: the price moved in the wallet's favour. */
    delayCostUsd: decimal,
    /** `delayCostUsd` over the value of the amount at the publication price. 0.02 is 2%. */
    delayCostShare: decimal,
  }),
  z.object({
    status: z.literal("no_publication_price"),
    /** `after_swap`: the first candle at or after the publication opens after the swap, so it is not a price before the fill. */
    reason: z.enum(["no_candle", "after_swap", "read_failed"]),
    swap: swapRef,
    token: tradedToken,
    ...withNews,
  }),
  /** The newest article before the swap is as old as `maxNewsAgeMinutes` or older: its `delaySeconds` is its age. */
  z.object({ status: z.literal("no_recent_news"), swap: swapRef, token: tradedToken, ...withNews }),
  z.object({ status: z.literal("no_news"), swap: swapRef, token: tradedToken }),
  /** The news pages did not reach back to the swap, so "no news" would be a claim about news the app never read. */
  z.object({ status: z.literal("news_not_covered"), swap: swapRef, token: tradedToken, coveredFrom: z.string() }),
  /** The news of the token's coin was not read (`reason`), so "no news" would be a claim about news the app never read. */
  z.object({ status: z.literal("news_not_read"), swap: swapRef, token: tradedToken, reason: unreadReason }),
  z.object({ status: z.literal("no_listed_coin"), swap: swapRef, token: tradedToken }),
  z.object({ status: z.literal("quote_swap"), swap: swapRef }),
  z.object({ status: z.literal("swap_not_priced"), swap: swapRef }),
]);

const totals = z.object({
  swaps: z.number().int(),
  /** Swaps with a recent article before them: `matched` and `no_publication_price`. */
  swapsWithNews: z.number().int(),
  /** Swaps in `swapsWithNews` whose delay cost is in the total. */
  swapsWithDelayCost: z.number().int(),
  swapsWithoutPublicationPrice: z.number().int(),
  swapsWithoutRecentNews: z.number().int(),
  swapsWithoutNews: z.number().int(),
  swapsNewsNotCovered: z.number().int(),
  swapsNewsNotRead: z.number().int(),
  swapsWithoutListedCoin: z.number().int(),
  quoteSwaps: z.number().int(),
  swapsNotPriced: z.number().int(),
  /** Seconds, over `swapsWithNews`. Null when there is none. */
  medianDelaySeconds: decimal.nullable(),
  totalDelayCostUsd: decimal,
});

export const latencySchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ready"),
    /** An article counts for a swap only when it was ingested less than this many minutes before it: `GAUGE_HORIZON_MINUTES`, the gauge's own limit. */
    maxNewsAgeMinutes: z.number().int(),
    /** The news read: the window asked for and, per coin, the span its pages cover. */
    news: z.object({
      window: z.object({ from: z.string(), to: z.string() }),
      coins: z.array(z.object({ symbol: z.string(), coveredFrom: z.string(), truncated: z.boolean() })),
      /** The coins whose news was not read. The swaps of these coins are `news_not_read` and the totals do not count them as "no news". */
      unreadCoins: z.array(z.object({ symbol: z.string(), reason: unreadReason })),
    }),
    swaps: z.array(entry),
    totals,
  }),
  z.object({
    status: z.literal("unavailable"),
    reason: z.enum(["no_angler_key", "no_news_recording", "news_failed"]),
  }),
]);

export type Latency = z.infer<typeof latencySchema>;
type ReadyLatency = Extract<Latency, { status: "ready" }>;
export type LatencyEntry = ReadyLatency["swaps"][number];
export type LatencyTotals = ReadyLatency["totals"];
export type LatencyToken = z.infer<typeof tradedToken>;
export type LatencyArticle = z.infer<typeof article>;
export type UnreadReason = z.infer<typeof unreadReason>;
