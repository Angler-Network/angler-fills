"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { SEGMENT_TRACK, segmentClass } from "@/components/ui/segmented";
import { SourceChip } from "@/components/ui/source-chip";
import type { LateEntry } from "@/lib/headline/study/late-entry-schema";
import { type LateScenario, lateEntryView } from "@/lib/headline/view/study/late-entry-view";
import { LATE_ENTRY_ANCHOR } from "@/lib/headline/view/rule/rule-link";
import { PROVIDERS } from "@/lib/shared/links";
import type { Provenance } from "@/lib/shared/provenance";
import { LateEntryTable } from "./late-entry-table";
import { toneClass } from "../trades/tone";

type LateEntryCardProps = {
  late: LateEntry;
  symbol: string;
  /** The rule's target hold, minutes. */
  holdingMinutes: number;
  pool: { name: string; address: string };
  /** CoinGecko read of the pool's minute candles. */
  candles: Provenance;
  /** Angler read of the news. */
  news: Provenance;
};

/** The rule's priced headlines again with the entry later and the same exit: gross moves of the past, nothing executed. */
export function LateEntryCard({ late, symbol, holdingMinutes, pool, candles, news }: LateEntryCardProps) {
  const [selected, setSelected] = useState<LateScenario>("firstClose");
  // The card mounts after the backtest is read, so the browser found no element for the link's fragment at load.
  useEffect(() => {
    if (window.location.hash === `#${LATE_ENTRY_ANCHOR}`) document.getElementById(LATE_ENTRY_ANCHOR)?.scrollIntoView();
  }, []);
  const view = lateEntryView(late, symbol, holdingMinutes);
  const shown = view.scenarios.find((scenario) => scenario.key === selected) ?? view.scenarios[0];
  const other = view.scenarios.find((scenario) => scenario.key !== selected) ?? view.scenarios[1];
  return (
    <Card id={LATE_ENTRY_ANCHOR} titleId="late-entry-title" title={view.title}>
      <p className="text-control text-app-muted">{view.question}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-chip bg-app-chip px-2 py-0.5 text-caption font-medium text-app-ink">{view.label}</span>
        <span className="text-caption text-app-muted">{view.blocked}</span>
        <SourceChip
          subject="Pool minute candles"
          provider={PROVIDERS.coingecko}
          provenance={candles}
          detail={`${pool.name} pool, ${pool.address}`}
        />
        {/* Named apart from the result's own News chip above, which keeps the "News by Angler" label. */}
        <SourceChip
          subject="Headlines compared (news ids in the table)"
          provider={{ ...PROVIDERS.angler, chipLabel: PROVIDERS.angler.name }}
          provenance={news}
        />
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <dl className="flex flex-col gap-1">
          <dt className="text-caption text-app-muted">{shown.caption}</dt>
          <dd aria-live="polite" className={`text-metric-lg tabular-nums ${toneClass(shown.tone)}`}>
            {shown.median}
          </dd>
          <dd className="text-caption text-app-faint">
            {other.label}: <span className="tabular-nums">{other.median}</span>
          </dd>
        </dl>
        <div role="group" aria-label="Entry" className={SEGMENT_TRACK}>
          {view.scenarios.map((scenario) => (
            <button
              key={scenario.key}
              type="button"
              aria-pressed={scenario.key === selected}
              onClick={() => setSelected(scenario.key)}
              className={segmentClass(scenario.key === selected)}
            >
              {scenario.label}
            </button>
          ))}
        </div>
      </div>
      <ul className="flex flex-col gap-1 text-control text-app-ink">
        <li>{view.compared}</li>
        <li>{view.difference}</li>
        <li>{view.flipped}</li>
        {view.readDelay !== null && <li>{view.readDelay}</li>}
        <li>{view.exit}</li>
        <li className="text-app-muted">{view.excluded}</li>
      </ul>
      <p className="text-caption text-app-faint">{view.limits}</p>
      <LateEntryTable late={late} pool={pool} />
    </Card>
  );
}
