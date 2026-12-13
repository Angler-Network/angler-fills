import Link from "next/link";
import { SourceChip } from "@/components/ui/source-chip";
import type { Featured } from "@/lib/landing/featured-rule";
import type { Finding } from "@/lib/landing/figures";
import type { Feature } from "@/lib/landing/read";
import { PROVIDERS } from "@/lib/links";
import { formatUtcDayMonth } from "@/lib/report/view/format-time";
import { formatCount, formatPercent, formatUsd, formatUsdSize } from "@/lib/format";
import { FindingMedians } from "./finding-medians";
import { PathSparkline } from "./path-sparkline";

type FindingCardProps = {
  feature: Feature | null;
  /** The backtest page's link to exactly the rule on the card. */
  ruleHref: string;
  /** The same rule's link that also replays one of its headlines step by step. */
  replayHref: string;
  /** The server is still reading the figures after a start: the card says so instead of "no headline". */
  reading: boolean;
};

/** "JUP headlines of importance 20 or more · hold 60 min · $1,000 a trade": the rule the card is about. */
function ruleLine({ rule }: Featured, symbol: string): string {
  return `${symbol} headlines of importance ${rule.minImportance} or more · hold ${rule.holdingMinutes} min · ${formatUsdSize(rule.sizeUsd)} a trade`;
}

/** The main figure: what the rule made after cost, or what its guard kept the reader out of. */
function Lead({ featured }: { featured: Featured }) {
  if (featured.kind === "edge") {
    return (
      <>
        <p className="text-metric-xl tabular-nums text-app-up">+{formatUsd(featured.netPnlUsd)}</p>
        <p className="text-control tabular-nums text-app-ink">
          Net after cost on {formatCount(featured.taken, "trade")}
          {featured.hitRate !== null && `, ${formatPercent(featured.hitRate)} of them won`}.
        </p>
      </>
    );
  }
  if (featured.kind === "guard") {
    return (
      <>
        <p className="text-metric-xl tabular-nums text-app-ink">
          {formatUsd(featured.avoidedLossUsd)}{" "}
          <span className="text-control tracking-normal text-app-muted">of net loss not taken</span>
        </p>
        <p className="text-control text-app-ink">
          Without the guard, the {formatCount(featured.blocked, "blocked trade")} on {featured.symbol} headlines would
          have netted {formatUsd(`-${featured.avoidedLossUsd}`)} after fees ({featured.gained} of {featured.blocked}{" "}
          gained).
        </p>
      </>
    );
  }
  return null;
}

function Sources({ finding }: { finding: Finding }) {
  return (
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
  );
}

/**
 * The featured rule over the news history: what it made after cost when it has an edge, else what its guard kept the
 * reader out of, and the median move and cost of its trades. Every figure comes from the backtest its link opens.
 */
export function FindingCard({ feature, ruleHref, replayHref, reading }: FindingCardProps) {
  const runLink = (
    <Link
      href={ruleHref}
      className="accent-focus inline-flex h-10 w-fit shrink-0 items-center rounded-control bg-app-accent px-4 text-control font-semibold text-app-on-accent transition-colors duration-150 hover:bg-app-accent/85 active:translate-y-px"
    >
      Run this backtest
    </Link>
  );
  const replayLink = (
    <Link
      href={replayHref}
      className="accent-focus w-fit text-control font-medium text-app-ink underline underline-offset-2 hover:text-app-accent"
    >
      Replay a headline step by step
    </Link>
  );
  if (feature === null) {
    return (
      <section
        aria-label="Featured rule"
        className="flex flex-col gap-3 rounded-card border border-app-hairline bg-app-card p-6 shadow-card"
      >
        <h2 className="text-setting-title text-app-ink">Test a news rule on real headlines</h2>
        <p role="status" className="text-control text-app-muted">
          {reading
            ? "The server is reading today's headlines and quotes for the featured rule; its figures show here in a moment. The backtest runs now from the button."
            : "No headline of the featured token has a price in the window yet. Open the backtest to pick another token."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {runLink}
          {replayLink}
        </div>
      </section>
    );
  }
  const { finding, featured, study } = feature;
  return (
    <section
      aria-label="Featured rule"
      className="flex flex-col gap-3 rounded-card border border-app-hairline bg-app-card p-6 shadow-card"
    >
      {/* The button beside the rule it runs: it stays above the fold under the hero. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          <h2 className="text-[13px] font-medium text-app-muted">
            {featured.kind === "edge" ? "Best rule of the grid, after cost" : "Featured rule"}
          </h2>
          <p className="text-[13px] tabular-nums text-app-ink">{ruleLine(featured, finding.symbol)}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {runLink}
          {replayLink}
        </div>
      </div>
      <Lead featured={featured} />
      <FindingMedians finding={finding} showVerdict={featured.kind === "plain"} />
      <p className="text-caption tabular-nums text-app-muted">
        n = {formatCount(finding.n, "headline")} with a price · {formatUtcDayMonth(finding.from)} to{" "}
        {formatUtcDayMonth(finding.to)}
      </p>
      <PathSparkline study={study} priced={finding.n} />
      <Sources finding={finding} />
    </section>
  );
}
