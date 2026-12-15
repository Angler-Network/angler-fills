import { SEGMENT_TRACK, segmentClass } from "@/components/ui/segmented";
import type { OhlcvTimeframe } from "@/lib/coingecko/endpoints/ohlcv";
import type { SpotInterval } from "@/lib/spot/chart/intervals";

type IntervalButtonsProps = {
  intervals: readonly SpotInterval[];
  value: OhlcvTimeframe;
  onChange: (timeframe: OhlcvTimeframe) => void;
};

export function IntervalButtons({ intervals, value, onChange }: IntervalButtonsProps) {
  return (
    <div role="group" aria-label="Candle interval" className={SEGMENT_TRACK}>
      {intervals.map(({ timeframe, label }) => (
        <button
          key={timeframe}
          type="button"
          aria-pressed={timeframe === value}
          onClick={() => onChange(timeframe)}
          className={segmentClass(timeframe === value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
