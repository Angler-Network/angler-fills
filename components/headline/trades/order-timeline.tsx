import type { TimelineStep } from "@/lib/headline/timeline/timeline";
import { actedText, NOT_RECORDED, timelineItems } from "@/lib/headline/view/trades/timeline-view";
import { toneClass } from "./tone";

type OrderTimelineProps = {
  steps: readonly TimelineStep[];
  /** What the prices are read from, for the caption: the pool and the source of its candles. */
  priceSource: string;
};

/**
 * The moments of one order from the publisher's time on, left to right: when each happened, the seconds since the step
 * before, the pool's price then and the move since the publisher's time. A moment that was not recorded says so.
 */
export function OrderTimeline({ steps, priceSource }: OrderTimelineProps) {
  const items = timelineItems(steps);
  const acted = actedText(steps);
  return (
    <figure className="@container flex flex-col gap-2">
      {acted !== null && <figcaption className="text-control text-app-ink">{acted}</figcaption>}
      <ol className="grid gap-3 @2xl:auto-cols-fr @2xl:grid-flow-col" aria-label="From the headline to the order">
        {items.map((item) => (
          <li
            key={item.key}
            className="relative flex flex-col gap-0.5 border-l-2 border-app-hairline-strong pl-3 @2xl:border-l-0 @2xl:border-t-2 @2xl:pl-0 @2xl:pt-2"
          >
            <span
              aria-hidden
              className={`absolute -left-[5px] top-1 size-2 rounded-full @2xl:-top-[5px] @2xl:left-0 ${item.timeText === NOT_RECORDED ? "bg-app-hairline-strong" : "bg-app-accent"}`}
            />
            <span className="text-caption text-app-muted">{item.label}</span>
            {item.gapText !== null && (
              <span className="text-control font-semibold tabular-nums text-app-ink">{item.gapText}</span>
            )}
            <span
              className={`text-caption tabular-nums ${item.timeText === NOT_RECORDED ? "text-app-faint" : "text-app-muted"}`}
            >
              {item.timeText}
            </span>
            {item.timeText !== NOT_RECORDED && (
              <>
                <span className="text-caption tabular-nums text-app-ink" title={item.priceSource ?? undefined}>
                  {item.priceText}
                </span>
                <span className={`text-caption tabular-nums ${toneClass(item.moveTone)}`}>{item.moveText}</span>
              </>
            )}
          </li>
        ))}
      </ol>
      <p className="text-caption text-app-faint">
        Price at each moment: the close of the last full minute before it, from {priceSource} (hover a price for its
        candle). Move: since the publisher&apos;s time, in the direction of the order; a plus was already in the price.
      </p>
    </figure>
  );
}
