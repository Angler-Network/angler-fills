import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/links";
import type { Latency } from "@/lib/report/ingest/latency-schema";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { unreadNewsText } from "@/lib/report/view/source-notes";
import { formatUtcIso } from "@/lib/report/view/format-time";
import { quoteSwapNote, sortLatency, UNAVAILABLE_TEXT, UNREAD_TEXT } from "@/lib/report/view/latency-view";
import { LatencySummary } from "./latency-summary";
import { LatencyTable } from "./latency-table";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type LatencySectionProps = {
  latency: Latency;
  network: string;
  provenance: WalletReport["provenance"];
};

/** What waiting cost: each swap against the price when the newest article about its token was published. */
export function LatencySection({ latency, network, provenance }: LatencySectionProps) {
  const listed = latency.status === "ready" ? sortLatency(latency.swaps).filter((e) => e.status !== "quote_swap") : [];
  const quoteNote =
    latency.status === "ready" ? quoteSwapNote(latency.swaps.length, latency.swaps.length - listed.length) : null;
  return (
    <Card titleId="latency-title" title="Latency tax">
      {latency.status === "unavailable" ? (
        <Notice>{UNAVAILABLE_TEXT[latency.reason]}</Notice>
      ) : (
        <>
          <p className="text-body text-app-muted">
            For each swap, the newest article about the token that Angler ingested less than {latency.maxNewsAgeMinutes}{" "}
            minutes before the swap, the same limit as the &quot;Am I late?&quot; gauge: a longer wait is the price
            trend of the day, not the cost of the delay, so that swap is charged no cost. The delay runs from the ingest
            time, the first moment the app could know. The cost counts from the publication: the price when the article
            was published against the price the swap paid. It therefore includes Angler&apos;s own lag between
            publication and ingest, shown on its own in each row. A positive cost is money lost to the delay.
          </p>
          {latency.news.unreadCoins.length > 0 && (
            <div role="status" className="rounded-card bg-app-field p-3 text-caption text-app-muted">
              <p>
                The news of {latency.news.unreadCoins.length} of{" "}
                {latency.news.coins.length + latency.news.unreadCoins.length} coins was not read. Their swaps are listed
                as &quot;not checked&quot; and are not counted as swaps without news. The totals cover the rest.
              </p>
              <ul className="mt-1">
                {latency.news.unreadCoins.map((coin) => (
                  <li key={coin.symbol}>
                    {coin.symbol}: {UNREAD_TEXT[coin.reason]}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <LatencySummary totals={latency.totals} maxNewsAgeMinutes={latency.maxNewsAgeMinutes} />
          {listed.length > 0 && (
            <LatencyTable entries={listed} network={network} maxNewsAgeMinutes={latency.maxNewsAgeMinutes} />
          )}
          {quoteNote !== null && <p className="text-body text-app-muted">{quoteNote}</p>}
          <ul className="text-caption text-app-faint">
            {latency.news.coins.map((coin) => (
              <li key={coin.symbol} className="tabular-nums">
                {coin.symbol} news read from {formatUtcIso(coin.coveredFrom)} to {formatUtcIso(latency.news.window.to)}
                {coin.truncated ? ": the pages ended before the window did, so older news was not read" : ""}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceChip
              subject="Prices at publication"
              provider={PROVIDERS.coingecko}
              provenance={provenance.coingecko}
            />
            <SourceChip
              subject="News"
              provider={PROVIDERS.angler}
              provenance={provenance.angler}
              detail={unreadNewsText(latency)}
            />
          </div>
        </>
      )}
    </Card>
  );
}
