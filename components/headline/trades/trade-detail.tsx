import { NewsRow } from "@/components/headline/arm/news-row";
import type { ReactNode } from "react";
import { ExactValues } from "@/components/ui/exact-values";
import { COST_AT_SIZE_LABEL, COST_OF_TRADE_LABEL, type TradeRowView } from "@/lib/headline/view/trades/trade-row";
import type { RowReplay } from "./row-replay";
import { toneClass } from "./tone";
import { OrderTimeline } from "./order-timeline";
import type { TimelineStep } from "@/lib/headline/timeline/timeline";

type TradeDetailProps = {
  row: TradeRowView;
  /** The trade's moments from the publisher's time to the entry, with the price at each. */
  timeline?: { steps: readonly TimelineStep[]; priceSource: string } | null;
  chart?: ReactNode;
  replay?: RowReplay | null;
};

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div data-label={label} className="flex flex-col gap-0.5">
      <dt className="text-caption text-app-muted">{label}</dt>
      <dd className="tabular-nums text-app-ink">{children}</dd>
    </div>
  );
}

function Candle({ point, wait }: { point: TradeRowView["entry"]; wait?: string | null }) {
  if (point === null) return <span className="text-app-faint">none</span>;
  return (
    <>
      {point.priceText}
      <span className="block text-caption text-app-muted">opens {point.timeText}, closes a minute later</span>
      {wait != null && (
        <span className="block text-caption text-app-muted">
          opens {wait} after Angler read it; its close is the entry price
        </span>
      )}
    </>
  );
}

function Figures({ money }: { money: NonNullable<TradeRowView["money"]> }) {
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid content-start gap-3 sm:grid-cols-2">
        <Item label="Gross (USD, % of size)">
          <span className={toneClass(money.grossTone)}>{money.grossText}</span>
          <span className="block text-caption text-app-muted">{money.grossReturnText}</span>
        </Item>
        <Item label="Net (USD)">
          <span className={toneClass(money.netTone)}>{money.netText}</span>
        </Item>
        <Item label={COST_AT_SIZE_LABEL}>
          {money.estimatedBpsText}
          <span className="block text-caption text-app-muted">Limit {money.limitBpsText}</span>
          <span className="block text-caption text-app-faint">{money.estimatedInputsText}</span>
        </Item>
        <Item label={COST_OF_TRADE_LABEL}>
          {money.realisedUsdText}
          <span className="block text-caption text-app-muted">{money.realisedBpsText}</span>
          {money.costNoteText !== null && (
            <span className="block text-caption text-app-muted">{money.costNoteText}</span>
          )}
          <span className="block text-caption text-app-faint">{money.realisedInputsText}</span>
        </Item>
      </dl>
      <ExactValues entries={money.exact} />
    </div>
  );
}

/** What a trade row opens to: the article and its times, the two candles, every figure with its inputs, and the candles round the trade. */
export function TradeDetail({ row, timeline, chart, replay }: TradeDetailProps) {
  const { article } = row;
  return (
    <div className="grid gap-4 rounded-control bg-app-panel p-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {timeline != null && (
        <div className="lg:col-span-2">
          <OrderTimeline steps={timeline.steps} priceSource={timeline.priceSource} />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-3">
        {article === null ? (
          <div className="flex flex-col gap-1 text-control">
            <span className="text-app-muted">News {row.newsId}</span>
            <span className="text-caption text-app-muted">
              Angler read it {row.ingestedText} (rounded up to the second)
            </span>
          </div>
        ) : (
          <NewsRow {...article} importance={article.importance} meta={`Published ${article.publishedText}`}>
            <p className="mt-1.5 text-[11px] text-app-muted">
              Angler read it {row.ingestedText} (rounded up to the second)
            </p>
          </NewsRow>
        )}
        {row.reason !== null && <p className="text-control text-app-muted">{row.reason}</p>}
        <dl className="grid grid-cols-2 gap-3">
          <Item label="Entry candle (close, USD)">
            <Candle point={row.entry} wait={row.entryWaitText} />
          </Item>
          <Item label="Exit candle (close, USD)">
            <Candle point={row.exit} />
          </Item>
        </dl>
        {chart != null && <div className="min-w-0">{chart}</div>}
        {replay?.ids.has(row.newsId) === true && (
          <div>
            <button
              type="button"
              disabled={replay.disabled}
              onClick={() => replay.onReplay(row.newsId)}
              className="accent-focus h-8 rounded-control bg-app-chip px-3 text-caption font-semibold text-app-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              Replay this headline now
            </button>
          </div>
        )}
      </div>
      {row.money === null ? (
        <p className="text-control text-app-faint">No figures: the trade has no prices.</p>
      ) : (
        <Figures money={row.money} />
      )}
    </div>
  );
}
