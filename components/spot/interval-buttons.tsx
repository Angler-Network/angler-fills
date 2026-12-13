import type { OhlcvTimeframe } from "@/lib/coingecko/ohlcv";
import type { SpotInterval } from "@/lib/spot/intervals";

type IntervalButtonsProps = {
  intervals: readonly SpotInterval[];
  value: OhlcvTimeframe;
  onChange: (timeframe: OhlcvTimeframe) => void;
};

export function IntervalButtons({ intervals, value, onChange }: IntervalButtonsProps) {
  return (
    <div role="group" aria-label="Candle interval" className="flex gap-1">
      {intervals.map(({ timeframe, label }) => (
        <button
          key={timeframe}
          type="button"
          aria-pressed={timeframe === value}
          onClick={() => onChange(timeframe)}
          className={`h-7 rounded-control px-2.5 text-control ${
            timeframe === value ? "bg-app-chip text-app-ink" : "text-app-muted hover:text-app-ink"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
