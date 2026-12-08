import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import type { Latency } from "@/lib/report/ingest/latency-schema";
import { formatUtcIso } from "@/lib/report/view/format-time";
import { sortLatency, UNAVAILABLE_TEXT } from "@/lib/report/view/latency-view";
import { LatencySummary } from "./latency-summary";
import { LatencyTable } from "./latency-table";

type LatencySectionProps = {
  latency: Latency;
};

/** What waiting cost: each swap against the price when the newest article about its token was published. */
export function LatencySection({ latency }: LatencySectionProps) {
  return (
    <section aria-labelledby="latency-title" className="flex flex-col gap-3 rounded-card bg-app-card p-4">
      <h2 id="latency-title" className="text-title">
        Latency tax
      </h2>
      {latency.status === "unavailable" ? (
        <p role="status" className="text-body text-app-muted">
          {UNAVAILABLE_TEXT[latency.reason]}
        </p>
      ) : (
        <>
          <p className="text-body text-app-muted">
            For each swap, the newest article about the token that Angler ingested before the swap, if it is recent
            enough. The delay runs from the ingest time, the first moment the app could know. The cost counts from the
            publication: the price when the article was published against the price the swap paid. It therefore includes
            Angler&apos;s own lag between publication and ingest, shown on its own in each row. A positive cost is money
            lost to the delay.
          </p>
          <LatencySummary totals={latency.totals} />
          <LatencyTable entries={sortLatency(latency.swaps)} />
          <ul className="text-label text-app-faint">
            {latency.news.coins.map((coin) => (
              <li key={coin.symbol} className="tabular-nums">
                {coin.symbol} news read from {formatUtcIso(coin.coveredFrom)} to {formatUtcIso(latency.news.window.to)}
                {coin.truncated ? ": the pages ended before the window did, so older news was not read" : ""}
              </li>
            ))}
          </ul>
          <CoingeckoAttribution subject="Prices at publication" />
        </>
      )}
    </section>
  );
}
