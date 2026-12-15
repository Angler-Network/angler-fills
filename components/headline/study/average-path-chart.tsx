import type { Study } from "@/lib/headline/study/schema";
import { pathGeometry } from "@/lib/headline/view/study/study-view";
import { formatRate } from "@/lib/shared/format";

const WIDTH = 480;
const HEIGHT = 140;
const PAD = 8;

type AveragePathChartProps = {
  study: Study;
  /** The headlines behind the path, for the caption. */
  priced: number;
};

/** The median path of the price after a headline, with the first-to-third-quartile band and the round-trip cost as a line. */
export function AveragePathChart({ study, priced }: AveragePathChartProps) {
  const geometry = pathGeometry(study, WIDTH, HEIGHT);
  if (geometry === null) return null;
  const caption = `Median path of the price after ${priced} headlines, from the entry to ${geometry.lastMinute} minutes. The band is the first to the third quartile; the dashed line is the round-trip cost, ${formatRate(study.roundTripBps)}.`;
  return (
    <figure className="flex flex-col gap-2">
      <svg
        role="img"
        aria-label={caption}
        viewBox={`${-PAD} ${-PAD} ${WIDTH + 2 * PAD} ${HEIGHT + 2 * PAD}`}
        preserveAspectRatio="none"
        className="h-48 w-full rounded-inset bg-app-chip/30 md:h-56"
      >
        {/* The chart spans the card at a fixed height; the lines keep their width whatever the scale. */}
        <polygon points={geometry.band} className="fill-app-accent/15" />
        <line
          x1={0}
          x2={WIDTH}
          y1={geometry.zeroY}
          y2={geometry.zeroY}
          vectorEffect="non-scaling-stroke"
          className="stroke-app-hairline-strong"
        />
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
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="stroke-app-accent"
        />
      </svg>
      <figcaption className="text-caption text-app-muted">{caption}</figcaption>
    </figure>
  );
}
