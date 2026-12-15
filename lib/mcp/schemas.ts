import { z } from "zod";
import { ruleSchema } from "@/lib/headline/schema/rule";
import { HOLDING_MINUTES_MAX, IMPORTANCE_MAX, IMPORTANCE_MIN } from "@/lib/headline/types";

// The inputs and outputs of the three tools. Every amount is a decimal string with its unit in the field name
// (`cost_bps`, `size_usd`); every output names its sources and carries the CoinGecko attribution.

export const ATTRIBUTION = "Data by CoinGecko";

const mint = z
  .string()
  .min(1)
  .describe(
    "Mint address of the token, or its symbol (for example JUP). A symbol is looked up on CoinGecko and the best listed match is used.",
  );
const wallet = z.string().min(1).describe("Base58 address of the Solana wallet.");
const sizeUsd = ruleSchema.shape.sizeUsd.describe(
  'Size of the trade in USD, a decimal string above 0, for example "1000".',
);

export const backtestInput = z.object({
  token: mint,
  min_importance: z
    .number()
    .int()
    .min(IMPORTANCE_MIN)
    .max(IMPORTANCE_MAX)
    .describe(
      `Smallest Angler news importance that triggers the order: a whole number from ${IMPORTANCE_MIN} to ${IMPORTANCE_MAX}.`,
    ),
  size_usd: sizeUsd,
  holding_minutes: z
    .number()
    .int()
    .min(1)
    .max(HOLDING_MINUTES_MAX)
    .describe(`Minutes between the entry and the exit: a whole number from 1 to ${HOLDING_MINUTES_MAX}.`),
  max_cost_bps: ruleSchema.shape.maxCostBps.describe(
    "A trade whose estimated round-trip cost is above this is blocked. Basis points, a decimal string at or above 0.",
  ),
});

export const reportInput = z.object({ wallet });

export const swapCostInput = z.object({
  token: mint,
  side: z
    .enum(["buy", "sell"])
    .describe("Direction of the swap. The pool model prices a buy and a sell of the same size alike."),
  size_usd: sizeUsd,
});

const decimal = z.string();

const source = z.object({
  provider: z.string().describe("Who gave the figures: CoinGecko, Angler or Solana."),
  endpoint: z.string().describe("The provider's endpoint the figures were read from."),
  read_at: z.string().describe("When they were read, ISO 8601 UTC. In demo mode: when the recording was made."),
  mode: z.enum(["live", "demo"]),
});

const common = {
  sources: z.array(source).describe("Where every figure comes from and when it was read."),
  attribution: z.literal(ATTRIBUTION),
  page_url: z.string().describe("The page of this app that shows the same figures."),
};

const spread = z.object({
  horizon_minutes: z.number().int().describe("Minutes after the entry."),
  sample_size: z.number().int().describe("Headlines with a price at this horizon."),
  median_move_bps: decimal.nullable().describe("Median move of the price after the news, basis points."),
  first_quartile_bps: decimal.nullable(),
  third_quartile_bps: decimal.nullable(),
});

export const backtestOutput = z.object({
  token: z.object({ mint: z.string(), symbol: z.string() }),
  rule: z.object({
    min_importance: z.number(),
    size_usd: decimal,
    holding_minutes: z.number().int(),
    max_cost_bps: decimal,
  }),
  sample_size: z
    .number()
    .int()
    .describe("Headlines the rule could trade that have an entry price: the sample of the medians."),
  median_move_after_news: z
    .array(spread)
    .describe("The move of the price after the headlines, by horizon, from the entry price."),
  round_trip_cost_bps: decimal.describe(
    "Estimated cost of getting in and out at the rule's size, basis points. An estimate, not a fill.",
  ),
  edge: z.object({
    verdict: z
      .enum(["edge", "no_edge", "not_checked"])
      .describe("no_edge: the round-trip cost is above the median move, so a guarded order is blocked."),
    median_move_bps: decimal.nullable(),
    cost_bps: decimal,
    holding_minutes: z.number().int(),
    sample_size: z.number().int(),
  }),
  totals: z.object({
    headlines: z.number().int(),
    trades_taken: z.number().int(),
    blocked_by_cost: z.number().int(),
    blocked_no_edge: z.number().int(),
    no_price: z.number().int(),
    skipped_late: z.number().int(),
    skipped_overlap: z.number().int(),
    gross_pnl_usd: decimal,
    cost_usd: decimal,
    net_pnl_usd: decimal,
    hit_rate: decimal.nullable().describe("Share of taken trades with a net gain, 0 to 1."),
  }),
  window: z.object({
    news_from: z.string(),
    news_to: z.string(),
    candles_from: z.string().nullable().describe("Oldest minute candle read, ISO 8601 UTC."),
    candles_to: z.string().nullable(),
    candle_windows_read: z.number().int(),
    candle_windows_planned: z.number().int(),
  }),
  pool: z.object({
    address: z.string(),
    name: z.string(),
    dex: z.string().nullable(),
    liquidity_usd: decimal.describe("The pool's liquidity today, not at the time of the trades."),
  }),
  ...common,
});

const costFigures = {
  total_cost_usd: decimal,
  cost_bps: decimal.describe("Total cost over the value sold, basis points."),
};

export const reportOutput = z.object({
  wallet: z.string(),
  window: z.object({ from: z.string(), to: z.string() }),
  ...costFigures,
  value_sold_usd: decimal,
  cost_by_pool: z.array(
    z.object({
      pool_address: z.string(),
      dex: z.string(),
      token_mint: z.string(),
      token_symbol: z.string().nullable(),
      swaps: z.number().int(),
      ...costFigures,
      pool_liquidity_usd: decimal.nullable().describe("The pool's liquidity today."),
    }),
  ),
  most_expensive_swaps: z
    .array(
      z.object({
        tx_signature: z.string(),
        explorer_url: z.string(),
        executed_at: z.string(),
        dex: z.string(),
        pool_address: z.string(),
        value_sold_usd: decimal,
        thin_liquidity: z.boolean().nullable(),
        ...costFigures,
      }),
    )
    .max(5),
  coverage: z.object({
    trades_read: z.number().int(),
    swaps_in_report: z.number().int(),
    swaps_in_totals: z.number().int(),
    without_market_price: z.number().int(),
    unreliable_market_price: z.number().int(),
    invalid_amount: z.number().int(),
    multiplier_not_read: z.number().int(),
    budget_exhausted: z.number().int(),
    without_network_fee: z.number().int(),
    excluded_anomalous: z.number().int(),
    more_trades_than_read: z.boolean(),
    network_fees_still_reading: z
      .boolean()
      .describe(
        "True while the server reads the network fees the Solana RPC limited: ask again for the complete report.",
      ),
  }),
  ...common,
});

export const swapCostOutput = z.object({
  token: z.object({ mint: z.string(), symbol: z.string().nullable() }),
  side: z.enum(["buy", "sell"]),
  size_usd: decimal,
  cost_usd: decimal.describe("Price impact plus the network fee of one swap."),
  cost_bps: decimal,
  price_impact_bps: decimal.describe("Impact of the size on the pool's liquidity, constant product, basis points."),
  network_fee_usd: decimal.nullable().describe("Null when no SOL price was read: the cost then leaves the fee out."),
  pool_share_bps: decimal.describe("The size over the pool's liquidity, basis points."),
  thin_pool: z.boolean().describe("True when the size is at the pool's thin-liquidity share or more."),
  cost_level: z
    .enum(["low", "medium", "high"])
    .describe("high when the pool is thin or the cost is above the high limit; medium from the medium limit."),
  pool: z.object({ address: z.string(), name: z.string(), dex: z.string().nullable(), liquidity_usd: decimal }),
  read_at: z.string().describe("When the pool was read, ISO 8601 UTC."),
  ...common,
});
