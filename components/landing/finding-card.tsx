import Link from "next/link";
import { SourceChip } from "@/components/ui/source-chip";
import { type Finding } from "@/lib/landing/figures";
import { PROVIDERS } from "@/lib/links";
import { formatRate, formatUsdSize } from "@/lib/format";
import { parseDecimal } from "@/lib/money";

type FindingCardProps = {
  finding: Finding | null;
};

const dayText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The rate in two sizes: the percent, large, and the bps beside it, so the number stays on one line on a phone. */
function signedParts(bps: string): { percent: string; basis: string } {
  const value = parseDecimal(bps);
  const [percent = "", basis = ""] = formatRate(value.abs()).split(" ");
  return { percent: `${value.gt(0) ? "+" : value.lt(0) ? "-" : ""}${percent}`, basis };
}

/** The finding of the default rule over the news history: what the price did after a headline, and what getting in cost. */
export function FindingCard({ finding }: FindingCardProps) {
  const move = finding === null ? null : signedParts(finding.medianMoveBps);
  const runLink = (
    <Link
      href="/headline"
      className="accent-focus inline-flex h-10 w-fit items-center rounded-cta bg-app-brand px-4 text-title text-app-on-brand"
    >
      Run this backtest
    </Link>
  );
  return (
    <section aria-label="Finding" className="flex flex-col gap-3 rounded-card bg-app-card p-6">
      {finding === null ? (
        <>
          <h2 className="text-title text-app-ink">Test a news rule on real headlines</h2>
          <p className="text-body text-app-muted">
            No headline of the default token has a price in the window yet. Open the backtest to pick another token.
          </p>
          {runLink}
        </>
      ) : (
        <>
          <h2 className="text-caption text-app-muted">Median move after a {finding.symbol} headline</h2>
          <p className="text-metric-xl tabular-nums text-app-ink">
            {move?.percent}{" "}
            <span className="text-body text-app-muted">
              {move?.basis} in {finding.holdingMinutes} min
            </span>
          </p>
          <p className="text-body tabular-nums text-app-ink">
            Round trip at {formatUsdSize(finding.sizeUsd)}: {formatRate(finding.medianCostBps)}
          </p>
          {finding.edgeVerdict === "no_edge" ? (
            <p className="text-body text-app-warn">
              The median move is inside the cost, so the guard blocks all {finding.n} trades: no edge, no trade.
            </p>
          ) : (
            parseDecimal(finding.medianMoveBps).abs().lte(parseDecimal(finding.medianCostBps)) && (
              <p className="text-body text-app-warn">
                The median move is inside the cost: a trade this size loses on average.
              </p>
            )
          )}
          <p className="text-caption tabular-nums text-app-muted">
            n = {finding.n} {finding.n === 1 ? "headline" : "headlines"} with a price · {dayText(finding.from)} to{" "}
            {dayText(finding.to)}
          </p>
          {runLink}
          <div className="flex flex-col gap-0.5">
            <SourceChip
              subject="Candles"
              provider={PROVIDERS.coingecko}
              provenance={finding.provenance}
              detail="pool minute OHLCV"
            />
            <SourceChip
              subject="News"
              provider={PROVIDERS.angler}
              provenance={finding.newsProvenance}
              detail="when Angler read it"
            />
          </div>
        </>
      )}
    </section>
  );
}
