import { formatRate, formatRateParts, formatUsdSize } from "@/lib/shared/format";
import { parseDecimal } from "@/lib/shared/money";
import type { Rule } from "@/lib/headline/types";
import type { Study } from "@/lib/headline/study/schema";

/** A move in bps as "+0.03% (3.3 bps)". A move that rounds to zero gets no sign. */
export function signedRate(value: string): string {
  const text = formatRate(value);
  return parseDecimal(value).gt(0) && formatRateParts(value).basis !== "0 bps" ? `+${text}` : text;
}

/** "45 to 59" or "60 and more": the importance a bucket holds. */
export function bucketLabel({ from, to }: { from: number; to: number | null }): string {
  return to === null ? `${from} and more` : `${from} to ${to}`;
}

/** The horizon of the study closest to the rule's holding time that has a move to report. Null with none. */
function horizonFor(study: Study, holdingMinutes: number) {
  const known = study.all.byHorizon.filter((point) => point.median !== null);
  return known.reduce<(typeof known)[number] | null>(
    (best, point) =>
      best === null || Math.abs(point.minutes - holdingMinutes) < Math.abs(best.minutes - holdingMinutes)
        ? point
        : best,
    null,
  );
}

/**
 * One sentence from the study: the median move after the rule's headlines, at the horizon nearest the holding time, next to
 * the cost of the round trip. It says when the move is inside the cost, and claims no profit. Null with no priced headline.
 */
export function studySentence(study: Study, symbol: string, rule: Rule): string | null {
  const point = horizonFor(study, rule.holdingMinutes);
  if (point === null || point.median === null) return null;
  const inside = parseDecimal(point.median).abs().lte(parseDecimal(study.roundTripBps));
  const head = `Headlines of importance ${rule.minImportance} or more moved ${symbol} a median of ${signedRate(point.median)} in ${point.minutes} minutes (n = ${point.n}). Your round trip costs ${formatRate(study.roundTripBps)} at ${formatUsdSize(rule.sizeUsd)}.`;
  return inside
    ? `${head} The median move is inside the cost.`
    : `${head} The median move is larger than the cost; the quartiles below show how far the moves spread.`;
}

export type PathGeometry = {
  /** Polyline points of the median, in SVG units. */
  median: string;
  /** Polygon points of the band between the first and the third quartile. */
  band: string;
  zeroY: number;
  costY: number;
  /** The bps at the top and the bottom of the chart, and the minute at the right edge. */
  topBps: number;
  bottomBps: number;
  lastMinute: number;
};

/** Where the median path, its quartile band and the cost line sit in a `width` x `height` box. Null with fewer than two points. */
export function pathGeometry(study: Study, width: number, height: number): PathGeometry | null {
  const points = study.path.flatMap((point) =>
    point.median === null || point.q1 === null || point.q3 === null
      ? []
      : [{ minutes: point.minutes, median: Number(point.median), q1: Number(point.q1), q3: Number(point.q3) }],
  );
  const first = points[0];
  const last = points.at(-1);
  if (first === undefined || last === undefined || points.length < 2) return null;
  const cost = Number(study.roundTripBps);
  const values = points.flatMap((point) => [point.q1, point.q3, point.median]).concat([0, cost, -cost]);
  const topBps = Math.max(...values);
  const bottomBps = Math.min(...values);
  const x = (minutes: number) => ((minutes - first.minutes) / (last.minutes - first.minutes)) * width;
  const y = (bps: number) => height - ((bps - bottomBps) / (topBps - bottomBps)) * height;
  const line = (pick: (point: (typeof points)[number]) => number) =>
    points.map((point) => `${x(point.minutes).toFixed(1)},${y(pick(point)).toFixed(1)}`);
  return {
    median: line((point) => point.median).join(" "),
    band: [...line((point) => point.q3), ...line((point) => point.q1).reverse()].join(" "),
    zeroY: y(0),
    costY: y(cost),
    topBps,
    bottomBps,
    lastMinute: last.minutes,
  };
}
