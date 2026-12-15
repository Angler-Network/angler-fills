import type Decimal from "decimal.js";
import { z } from "zod";
import { BPS_SCALE, parseDecimal, toDecimalString } from "@/lib/shared/money";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import type { PricedTrade, TradeResult } from "@/lib/headline/types";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { spreadOf } from "./stats";

const rowSchema = z.object({
  /** Null: any lag, every compared headline. */
  withinSeconds: z.number().int().nullable(),
  n: z.number().int(),
  /** Median gross move in bps in the rule's direction, `spreadOf`'s rounding. Null with no headline. */
  medianBps: z.string().nullable(),
  /** Of the `n`, the headlines the rule blocked (cost or edge). */
  blocked: z.number().int(),
});

export const receivedWithinSchema = z.object({
  /** Headlines with an entry and an exit price, whatever their status: the set compared. */
  compared: z.number().int(),
  /** "Any" first, then one row per threshold, ascending. */
  rows: z.array(rowSchema),
  /** Compared headlines with no usable publication time: in "Any" only. */
  noPublishedTime: z.number().int(),
  /** Compared headlines Angler received before their stated publication time: in "Any" only. */
  negativeLag: z.number().int(),
  /** The rule's headlines Angler flagged late; the engine skips them, so none is compared. */
  late: z.number().int(),
  /** The compared headline with the longest lag. Null with none. */
  slowest: z
    .object({ newsId: z.string(), publishedAt: z.string(), ingestedAt: z.string(), lagSeconds: z.string() })
    .nullable(),
});

export type ReceivedWithin = z.infer<typeof receivedWithinSchema>;

type ArticleTimes = { publishedAt: string; ingestedAt: string };

/** Digits after the decimal point of an ISO time, which `Date.parse` cuts to milliseconds. */
const FRACTION = /\.(\d+)/;

/** Unix seconds of an ISO time, every fractional digit kept. Null when it is not a time. */
function exactSeconds(iso: string): Decimal | null {
  const fraction = FRACTION.exec(iso)?.[1];
  const whole = Date.parse(iso.replace(FRACTION, ""));
  if (Number.isNaN(whole)) return null;
  const seconds = parseDecimal(String(whole)).div(MS_PER_SECOND);
  return fraction === undefined ? seconds : seconds.plus(parseDecimal(`0.${fraction}`));
}

/** Seconds from the publisher's time to Angler's ingest time, exact to the digits sent. Null with no usable time. */
export function lagSecondsOf(article: ArticleTimes | undefined): Decimal | null {
  if (article === undefined) return null;
  const published = exactSeconds(article.publishedAt);
  const ingested = exactSeconds(article.ingestedAt);
  return published === null || ingested === null ? null : ingested.minus(published);
}

const grossBps = (trade: PricedTrade) => parseDecimal(trade.grossReturn).times(BPS_SCALE);
const isBlocked = (trade: PricedTrade) => trade.status !== "taken";

function rowOf(withinSeconds: number | null, trades: readonly PricedTrade[]) {
  const { n, median } = spreadOf(trades.map(grossBps));
  return { withinSeconds, n, medianBps: median, blocked: trades.filter(isBlocked).length };
}

/**
 * The gross move of the rule's priced headlines, kept by how soon after publication Angler received them. A lag equal to
 * a threshold is within it. A headline with no publication time or a negative lag is in "Any" only. Read-only: the
 * trades, the totals and the edge are not changed.
 */
export function receivedWithin(
  trades: readonly TradeResult[],
  articles: Readonly<Record<string, ArticleTimes>>,
  thresholdsSeconds: readonly number[],
): ReceivedWithin {
  const priced = trades.filter(isPricedTrade);
  const lagged = priced.map((trade) => ({ trade, lag: lagSecondsOf(articles[trade.newsId]) }));
  const timed = lagged.flatMap(({ trade, lag }) => (lag === null || lag.isNegative() ? [] : [{ trade, lag }]));
  const slowest = timed.reduce<(typeof timed)[number] | null>(
    (best, item) => (best === null || item.lag.gt(best.lag) ? item : best),
    null,
  );
  const slowestArticle = slowest === null ? undefined : articles[slowest.trade.newsId];
  return {
    compared: priced.length,
    rows: [
      rowOf(null, priced),
      ...thresholdsSeconds.map((seconds) =>
        rowOf(
          seconds,
          timed.filter(({ lag }) => lag.lte(seconds)).map(({ trade }) => trade),
        ),
      ),
    ],
    noPublishedTime: lagged.filter(({ lag }) => lag === null).length,
    negativeLag: lagged.filter(({ lag }) => lag?.isNegative() === true).length,
    late: trades.filter((trade) => trade.status === "skipped_late").length,
    slowest:
      slowest === null || slowestArticle === undefined
        ? null
        : {
            newsId: slowest.trade.newsId,
            publishedAt: slowestArticle.publishedAt,
            ingestedAt: slowestArticle.ingestedAt,
            lagSeconds: toDecimalString(slowest.lag),
          },
  };
}
