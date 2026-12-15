import Link from "next/link";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/shared/links";
import type { Latency } from "@/lib/report/schema/latency-schema";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { unreadNewsText } from "@/lib/report/view/summary/source-notes";
import { formatUtcIso } from "@/lib/shared/format-time";
import { newsOverview, otherSwapsNote, UNAVAILABLE_TEXT, UNREAD_TEXT } from "@/lib/report/view/latency/latency-view";
import { LatencyTable } from "./latency-table";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type LatencySectionProps = {
  latency: Latency;
  network: string;
  provenance: WalletReport["provenance"];
  /** Another wallet whose swaps came after headlines, offered when this one has none. */
  newsExample: { address: string; name: string } | null;
};

function UnreadCoins({ latency }: { latency: Extract<Latency, { status: "ready" }> }) {
  if (latency.news.unreadCoins.length === 0) return null;
  return (
    <div role="status" className="rounded-inset bg-app-field p-3 text-caption text-app-muted">
      <p>
        The news of {latency.news.unreadCoins.length} of {latency.news.coins.length + latency.news.unreadCoins.length}{" "}
        coins was not read. Their swaps are listed as &quot;not checked&quot; and are not counted as swaps without news.
        The totals cover the rest.
      </p>
      <ul className="mt-1">
        {latency.news.unreadCoins.map((coin) => (
          <li key={coin.symbol}>
            {coin.symbol}: {UNREAD_TEXT[coin.reason]}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Method({ latency }: { latency: Extract<Latency, { status: "ready" }> }) {
  return (
    <details className="text-caption text-app-muted">
      <summary className="cursor-pointer">How the cost of waiting is counted, and the news read</summary>
      <p className="mt-2 text-control">
        For each swap, the newest article about the token that Angler read less than {latency.maxNewsAgeMinutes} minutes
        before the swap, the same limit as the &quot;Am I late?&quot; gauge: a longer wait is the price trend of the
        day, not the cost of the delay, so that swap is charged no cost. The delay runs from the time Angler read it,
        the first moment the app could know. The cost counts from the publication: the price when the article was
        published against the price the swap paid. It therefore includes Angler&apos;s own lag between publication and
        the time it read the article, shown on its own in each row. A positive cost is money lost to the delay.
      </p>
      <ul className="mt-2">
        {latency.news.coins.map((coin) => (
          <li key={coin.symbol} className="tabular-nums">
            {coin.symbol} news read from {formatUtcIso(coin.coveredFrom)} to {formatUtcIso(latency.news.window.to)}
            {coin.truncated ? ": the pages ended before the window did, so older news was not read" : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What waiting cost: each swap that came within the news window of a headline, against the price when it was published. */
export function LatencySection({ latency, network, provenance, newsExample }: LatencySectionProps) {
  if (latency.status === "unavailable") {
    return (
      <Card titleId="latency-title" title="News before your swaps">
        <Notice>{UNAVAILABLE_TEXT[latency.reason]}</Notice>
      </Card>
    );
  }
  const overview = newsOverview(latency);
  const others = otherSwapsNote(latency);
  return (
    <Card titleId="latency-title" title="News before your swaps">
      <UnreadCoins latency={latency} />
      <p className="text-control">
        {overview.text}
        {overview.kind === "none" && newsExample !== null && (
          <>
            {" "}
            <Link href={`/report/${newsExample.address}`} className="underline underline-offset-2">
              See {newsExample.name}, whose swaps did
            </Link>
            .
          </>
        )}
      </p>
      {overview.kind === "matches" && <LatencyTable entries={overview.entries} network={network} />}
      {others !== null && <p className="text-caption text-app-muted">{others}</p>}
      <Method latency={latency} />
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceChip subject="Prices at publication" provider={PROVIDERS.coingecko} provenance={provenance.coingecko} />
        <SourceChip
          subject="News"
          provider={PROVIDERS.angler}
          provenance={provenance.angler}
          detail={unreadNewsText(latency)}
        />
      </div>
    </Card>
  );
}
