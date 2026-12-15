import { type ChartCandle, pricePrecision } from "@/lib/spot/chart/chart-data";
import { closeLine } from "@/lib/spot/chart/close-line";
import { formatUtcMinute } from "@/lib/shared/format-time";
import { trueMinus } from "./true-minus";

type CloseLineChartProps = {
  candles: readonly ChartCandle[];
};

/** The SVG's own units: `preserveAspectRatio="none"` stretches them to the box, and the stroke keeps its width. */
const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 300;

/** The candles' close prices as a plain line, drawn without the GPU: what the page shows when the chart widget cannot start. */
export function CloseLineChart({ candles }: CloseLineChartProps) {
  const line = closeLine(candles, VIEW_WIDTH, VIEW_HEIGHT);
  const decimals = pricePrecision(candles);
  const price = (value: number) => trueMinus(value.toFixed(decimals));
  return (
    <figure aria-label="Close prices" className="flex h-full flex-col gap-2 bg-app-card p-3">
      {line && (
        <>
          <div className="flex min-h-0 flex-1 gap-2">
            <svg
              viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
              preserveAspectRatio="none"
              className="h-full min-w-0 flex-1 overflow-visible text-app-accent"
              aria-hidden="true"
            >
              <polyline
                points={line.points}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="flex flex-col justify-between text-caption tabular-nums text-app-muted">
              <span>{price(line.high)}</span>
              <span>{price(line.low)}</span>
            </div>
          </div>
          <div className="flex justify-between gap-2 text-caption tabular-nums text-app-muted">
            <span>{formatUtcMinute(line.fromTime)}</span>
            <span>{formatUtcMinute(line.toTime)}</span>
          </div>
        </>
      )}
      <figcaption className="text-center text-caption text-app-faint">
        Close prices only. The interactive chart needs WebGPU or WebGL2.
      </figcaption>
    </figure>
  );
}
