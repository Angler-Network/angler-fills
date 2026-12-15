import type Decimal from "decimal.js";
import { BPS_SCALE, parseDecimal } from "@/lib/shared/money";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";
import { type CloseCandle, firstCloseOpeningAtOrAfter } from "../../shared/market/entry-exit";
import type { NewsInput } from "../types";
import type { Study } from "./schema";
import { spreadOf } from "./stats";

export type StudyInput = {
  /** Distinct headlines the rule could trade: not late, at or above its minimum importance. */
  items: readonly NewsInput[];
  /** From `usableCloses`. */
  candles: readonly CloseCandle[];
  gapMinutes: number;
  minImportance: number;
  /** Minutes after the entry at which the move is read, and the step of the path between the entry and the last of them. */
  horizons: readonly number[];
  pathStepMinutes: number;
  /** Importance at which a new bucket starts, ascending. */
  bucketStarts: readonly number[];
  roundTripBps: string;
};

type Headline = { importance: number; moves: ReadonlyMap<number, Decimal> };

/** The minutes the path is read at: 0, the step, twice the step, up to the last horizon, and every horizon. */
export function pathMinutes(horizons: readonly number[], step: number): number[] {
  const last = Math.max(...horizons);
  const steps = Array.from({ length: Math.floor(last / step) + 1 }, (_, index) => index * step);
  return [...new Set([...steps, ...horizons])].sort((a, b) => a - b);
}

/**
 * The move of the price after each headline, from the entry price (the close of the first candle at or after the ingest
 * time, as a trade is entered) to the close of the first candle at or after the entry candle plus the minutes. A point
 * with no candle within the gap is left out of its own figure only. A headline with no entry price is not in the study.
 */
function headlineMoves(item: NewsInput, input: StudyInput, minutes: readonly number[]): Headline | null {
  const entry = firstCloseOpeningAtOrAfter(input.candles, item.ingestedAt, input.gapMinutes);
  if (entry === null) return null;
  const base = parseDecimal(entry.price);
  const moves = new Map<number, Decimal>();
  for (const offset of minutes) {
    const point = firstCloseOpeningAtOrAfter(
      input.candles,
      entry.candleTime + offset * SECONDS_PER_MINUTE,
      input.gapMinutes,
    );
    if (point !== null) moves.set(offset, parseDecimal(point.price).div(base).minus(1).times(BPS_SCALE));
  }
  return { importance: item.importanceScore, moves };
}

function spreads(headlines: readonly Headline[], minutes: readonly number[]) {
  return minutes.map((offset) => ({
    minutes: offset,
    ...spreadOf(headlines.flatMap(({ moves }) => moves.get(offset) ?? [])),
  }));
}

/** Where each bucket starts: the rule's minimum, then every configured start above it. */
function bucketEdges(minImportance: number, starts: readonly number[]): number[] {
  return [minImportance, ...starts.filter((start) => start > minImportance)];
}

/** Median and quartile band of the move after a headline, in all and by importance, and the median path. */
export function eventStudy(input: StudyInput): Study {
  const minutes = pathMinutes(input.horizons, input.pathStepMinutes);
  const headlines = input.items.flatMap((item) => headlineMoves(item, input, minutes) ?? []);
  const edges = bucketEdges(input.minImportance, input.bucketStarts);
  return {
    roundTripBps: input.roundTripBps,
    all: { priced: headlines.length, byHorizon: spreads(headlines, input.horizons) },
    buckets: edges.map((from, index) => {
      const next = edges[index + 1];
      const inside = headlines.filter(
        ({ importance }) => importance >= from && (next === undefined || importance < next),
      );
      return {
        from,
        to: next === undefined ? null : next - 1,
        priced: inside.length,
        byHorizon: spreads(inside, input.horizons),
      };
    }),
    path: spreads(headlines, minutes),
  };
}
