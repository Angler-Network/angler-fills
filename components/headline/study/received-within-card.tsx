"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { SourceChip } from "@/components/ui/source-chip";
import { SEGMENT_TRACK, segmentClass } from "@/components/ui/segmented";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import {
  apartText,
  keptText,
  LIMITS_TEXT,
  medianText,
  slowestText,
  statusText,
  withinLabel,
} from "@/lib/headline/view/study/received-within-view";
import { PROVIDERS } from "@/lib/shared/links";

type ReceivedWithinCardProps = {
  response: Pick<BacktestResponse, "receivedWithin" | "articles" | "provenance" | "newsProvenance">;
};

const CELL = "whitespace-nowrap px-2 py-2 md:px-3";

/** How the gross move of the rule's headlines changes when only those Angler received soon after publication are kept. Analysis only: no trade changes. */
export function ReceivedWithinCard({ response }: ReceivedWithinCardProps) {
  const view = response.receivedWithin;
  const [selected, setSelected] = useState<number | null>(null);
  const [any] = view.rows;
  if (view.compared === 0 || any === undefined) return null;
  const row = view.rows.find((item) => item.withinSeconds === selected) ?? any;
  const example = view.slowest === null ? undefined : response.articles[view.slowest.newsId];
  return (
    <Card titleId="received-within-title" title="Received within: the move by how fast the news arrived">
      <div role="group" aria-label="Received within" className={`${SEGMENT_TRACK} self-start`}>
        {view.rows.map(({ withinSeconds }) => (
          <button
            key={withinSeconds ?? "any"}
            type="button"
            aria-pressed={withinSeconds === row.withinSeconds}
            onClick={() => setSelected(withinSeconds)}
            className={segmentClass(withinSeconds === row.withinSeconds)}
          >
            {withinLabel(withinSeconds)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1 rounded-inset bg-app-chip p-3" aria-live="polite">
          <p className="text-caption text-app-muted">{keptText(row, view.compared)}</p>
          <p className="text-metric-lg tabular-nums text-app-ink">{medianText(row)}</p>
          <p className="text-caption text-app-muted">Median gross move in the rule&apos;s direction</p>
          <p className="text-caption text-app-faint">{statusText(row)}</p>
        </div>
        <div role="region" aria-label="Move by lag, scrolls sideways" tabIndex={0} className="overflow-x-auto">
          <table className="w-full text-left text-control">
            <thead>
              <tr className="text-[11px] font-medium text-app-faint">
                <th scope="col" className={`${CELL} font-normal`}>
                  Within
                </th>
                <th scope="col" className={`${CELL} font-normal`}>
                  n
                </th>
                <th scope="col" className={`${CELL} font-normal`}>
                  Median gross
                </th>
                <th scope="col" className={`${CELL} font-normal`}>
                  Blocked
                </th>
              </tr>
            </thead>
            <tbody>
              {view.rows.map((item) => (
                <tr
                  key={item.withinSeconds ?? "any"}
                  className={`border-t border-app-hairline tabular-nums ${item === row ? "text-app-ink" : "text-app-muted"}`}
                >
                  <th scope="row" className={`${CELL} font-normal`}>
                    {withinLabel(item.withinSeconds)}
                  </th>
                  <td className={CELL}>{item.n}</td>
                  <td className={CELL}>{medianText(item)}</td>
                  <td className={CELL}>{item.blocked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {view.slowest !== null && (
        <p className="text-caption text-app-muted">
          Slowest compared headline,{" "}
          {example?.url ? (
            <a href={example.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {example.title}
            </a>
          ) : (
            (example?.title ?? `news ${view.slowest.newsId}`)
          )}
          : {slowestText(view.slowest)}
        </p>
      )}
      <p className="text-caption text-app-muted">{apartText(view)}</p>
      <p className="text-caption text-app-faint">{LIMITS_TEXT}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceChip
          subject="News times"
          provider={{ ...PROVIDERS.angler, chipLabel: PROVIDERS.angler.name }}
          provenance={response.newsProvenance}
          detail="published_at and ingested_at of each headline"
        />
        <SourceChip
          subject="Entry and exit prices"
          provider={PROVIDERS.coingecko}
          provenance={response.provenance}
          detail="pool minute candles"
        />
      </div>
    </Card>
  );
}
