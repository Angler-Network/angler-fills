"use client";

import { Fragment, useId, useState } from "react";
import { StatTile } from "@/components/ui/stat-tile";
import { Card } from "@/components/ui/card";
import { SourceChip } from "@/components/ui/source-chip";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import {
  domainLabel,
  medianText,
  optionLabel,
  publisherOutFigures,
  publisherScopeLine,
} from "@/lib/headline/view/study/publisher-out";
import { PROVIDERS } from "@/lib/shared/links";

type PublisherOutCardProps = {
  response: Pick<BacktestResponse, "byPublisher" | "result" | "newsProvenance" | "provenance">;
};

const NONE = "none";
/** The result's own source chips name the "News by Angler" link: this card names the provider alone. */
const ANGLER = { ...PROVIDERS.angler, chipLabel: PROVIDERS.angler.name };

/** A domain that may break after a dot on a narrow screen, never inside a name: "cryptobriefing.<wbr>com". */
function DomainName({ domain }: { domain: string | null }) {
  return domainLabel(domain)
    .split(".")
    .map((part, index) => (
      <Fragment key={index}>
        {index > 0 && (
          <>
            .<wbr />
          </>
        )}
        <span className="whitespace-nowrap">{part}</span>
      </Fragment>
    ));
}

/** How much the median move of the backtest leans on one publisher: the same sample with one article domain left out. */
export function PublisherOutCard({ response }: PublisherOutCardProps) {
  const { byPublisher } = response;
  const [chosenIndex, setChosenIndex] = useState<number | null>(null);
  const selectId = useId();
  if (byPublisher.baseline.n === 0) return null;
  const chosen = chosenIndex === null ? null : (byPublisher.domains[chosenIndex] ?? null);
  const figures = publisherOutFigures(byPublisher, chosen);
  return (
    <Card titleId="publisher-out-title" title="Remove one publisher">
      <p className="text-caption text-app-muted">{publisherScopeLine(response.result.trades)}</p>
      <div className="flex flex-wrap items-center gap-2 text-control text-app-ink">
        <label htmlFor={selectId}>Leave out one domain</label>
        <select
          id={selectId}
          value={chosenIndex === null ? NONE : String(chosenIndex)}
          onChange={(event) => setChosenIndex(event.target.value === NONE ? null : Number(event.target.value))}
          className="accent-focus h-8 max-w-full rounded-lg border border-app-field-border bg-app-field px-2 text-control text-app-ink"
        >
          <option value={NONE}>None</option>
          {byPublisher.domains.map((group, index) => (
            <option key={group.domain ?? ""} value={String(index)}>
              {optionLabel(group)}
            </option>
          ))}
        </select>
      </div>
      <dl className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <StatTile label={figures.label} value={figures.value} hint={figures.leftText} />
        <StatTile label="Baseline" value={figures.baselineValue} hint={figures.baselineText} />
      </dl>
      <div role="region" aria-label="Every domain left out, scrolls sideways" tabIndex={0} className="overflow-x-auto">
        <table className="w-full text-left text-control">
          <caption className="pb-2 text-left text-caption text-app-muted">
            Each domain left out in turn: the median gross move of the headlines of every other domain.
          </caption>
          <thead>
            <tr className="text-[11px] font-medium text-app-faint">
              {["Domain", "Left out", "Left", "Median of the rest"].map((header) => (
                <th key={header} scope="col" className="px-3 py-2 font-normal">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {byPublisher.domains.map((group) => (
              <tr
                key={group.domain ?? ""}
                className={`border-t border-app-hairline ${group === chosen ? "bg-app-chip" : ""}`}
              >
                <th scope="row" className="px-3 py-2 font-normal text-app-ink">
                  <DomainName domain={group.domain} />
                </th>
                <td className="px-3 py-2 tabular-nums">{group.out}</td>
                <td className="px-3 py-2 tabular-nums">{group.left}</td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-app-ink">
                  {medianText(group.medianLeftBps)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-caption text-app-faint">
        Leaving a domain out shows how much the result leans on it. It does not rate the publisher and does not filter
        trades. A domain is the host of the article link, not always one publisher: t.me holds many Telegram channels.
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceChip
          subject="Headlines and their links"
          provider={ANGLER}
          provenance={response.newsProvenance}
          detail="news id and article url"
        />
        <SourceChip
          subject="Gross moves"
          provider={PROVIDERS.coingecko}
          provenance={response.provenance}
          detail="pool minute candles: entry and exit closes"
        />
      </div>
    </Card>
  );
}
