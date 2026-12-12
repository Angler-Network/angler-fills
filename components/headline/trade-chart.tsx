import type { TradeCharts } from "@/lib/headline/study/schema";

const WIDTH = 480;
const HEIGHT = 200;
const PAD = 8;
const CANDLE_GAP = 0.2;

type Marker = { time: number; label: string };

type TradeChartProps = {
  candles: TradeCharts[string];
  /** Unix seconds Angler read the headline, and the candles the trade entered and left at (their start times). */
  ingestedAt: number;
  entryTime: number | null;
  exitTime: number | null;
  /** The minutes between the entry and the exit that the rule holds, shaded. */
  holdSeconds: number;
};

/** Minute candles round one trade: a line where Angler read the headline, the entry and exit candles marked, the hold shaded. */
export function TradeChart({ candles, ingestedAt, entryTime, exitTime, holdSeconds }: TradeChartProps) {
  const first = candles[0];
  const last = candles.at(-1);
  if (first === undefined || last === undefined)
    return <p className="text-caption text-app-faint">No candles near this trade.</p>;
  const start = Math.min(first[0], ingestedAt);
  const end = Math.max(last[0], exitTime ?? 0);
  const lows = candles.map((candle) => candle[3]);
  const highs = candles.map((candle) => candle[2]);
  const bottom = Math.min(...lows);
  const top = Math.max(...highs);
  const span = end - start || 1;
  const range = top - bottom || 1;
  const x = (time: number) => ((time - start) / span) * WIDTH;
  const y = (price: number) => HEIGHT - ((price - bottom) / range) * HEIGHT;
  const width = Math.max(2, (WIDTH / candles.length) * (1 - CANDLE_GAP));
  const markers: Marker[] = [
    ...(entryTime === null ? [] : [{ time: entryTime, label: "Entry" }]),
    ...(exitTime === null ? [] : [{ time: exitTime, label: "Exit" }]),
  ];
  const caption = `Minute candles from ${new Date(first[0] * 1000).toISOString().slice(11, 16)} to ${new Date(last[0] * 1000).toISOString().slice(11, 16)} UTC. The line is the time Angler read the headline.`;
  return (
    <figure className="flex flex-col gap-1">
      <svg
        role="img"
        aria-label={caption}
        viewBox={`${-PAD} ${-PAD} ${WIDTH + 2 * PAD} ${HEIGHT + 2 * PAD}`}
        className="h-60 w-full"
      >
        {entryTime !== null && (
          <rect
            x={x(entryTime)}
            y={0}
            width={Math.max(0, x(entryTime + holdSeconds) - x(entryTime))}
            height={HEIGHT}
            className="fill-app-brand/10"
          />
        )}
        {candles.map(([time, open, high, low, close]) => {
          const up = close >= open;
          const tone = up ? "stroke-app-up fill-app-up" : "stroke-app-down fill-app-down";
          return (
            <g key={time} className={tone}>
              <line x1={x(time) + width / 2} x2={x(time) + width / 2} y1={y(high)} y2={y(low)} />
              <rect
                x={x(time)}
                y={Math.min(y(open), y(close))}
                width={width}
                height={Math.max(1, Math.abs(y(open) - y(close)))}
              />
            </g>
          );
        })}
        <line
          x1={x(ingestedAt)}
          x2={x(ingestedAt)}
          y1={0}
          y2={HEIGHT}
          strokeDasharray="4 3"
          className="stroke-app-ink"
        />
        {markers.map(({ time, label }) => (
          <g key={label}>
            <line x1={x(time) + width / 2} x2={x(time) + width / 2} y1={0} y2={HEIGHT} className="stroke-app-brand" />
            <text x={x(time) + width / 2 + 3} y={10} className="fill-app-brand text-[10px]">
              {label}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="text-caption text-app-muted">{caption}</figcaption>
    </figure>
  );
}
