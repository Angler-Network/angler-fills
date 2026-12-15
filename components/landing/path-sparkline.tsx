import type { Study } from "@/lib/headline/study/schema";
import { pathGeometry } from "@/lib/headline/view/study/study-view";
import { formatRate } from "@/lib/shared/format";

const WIDTH = 560;
const HEIGHT = 72;
const PAD = 4;

type PathSparklineProps = {
  study: Study;
  /** The headlines behind the path, for the caption. */
  priced: number;
};

/**
 * The median path of the price after the featured rule's headlines, small: the band of the middle half, the zero line
 * and the round-trip cost as a dashed line, so the card shows at a glance whether the move clears the cost.
 */
export function PathSparkline({ study, priced }: PathSparklineProps) {
  const geometry = pathGeometry(study, WIDTH, HEIGHT);
  if (geometry === null) return null;
  const cost = formatRate(study.roundTripBps);
  const label = `Median path of the price after ${priced} headlines, from the entry to ${geometry.lastMinute} minutes, against the round-trip cost of ${cost}.`;
  return (
    <figure className="flex flex-col gap-1.5 border-t border-app-hairline pt-3">
      <figcaption className="flex items-baseline justify-between gap-3 text-[12px] text-app-muted">
        <span>Median path after a headline, 0 to {geometry.lastMinute} min</span>
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <svg aria-hidden viewBox="0 0 16 2" className="h-0.5 w-4">
            <line x1={0} x2={16} y1={1} y2={1} strokeDasharray="3 3" className="stroke-app-muted" />
          </svg>
          round trip {cost}
        </span>
      </figcaption>
      <svg
        role="img"
        aria-label={label}
        viewBox={`${-PAD} ${-PAD} ${WIDTH + 2 * PAD} ${HEIGHT + 2 * PAD}`}
        preserveAspectRatio="none"
        className="h-16 w-full"
      >
        <polygon points={geometry.band} className="fill-app-brand/15" />
        <line x1={0} x2={WIDTH} y1={geometry.zeroY} y2={geometry.zeroY} className="stroke-app-hairline-strong" />
        <line
          x1={0}
          x2={WIDTH}
          y1={geometry.costY}
          y2={geometry.costY}
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
          className="stroke-app-muted"
        />
        <polyline
          points={geometry.median}
          fill="none"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
          className="stroke-app-brand"
        />
      </svg>
    </figure>
  );
}
