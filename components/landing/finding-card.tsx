import Link from "next/link";
import { SourceChip } from "@/components/ui/source-chip";
import type { Featured } from "@/lib/landing/featured-rule";
import { type Finding, signedMoveOf } from "@/lib/landing/figures";
import type { Feature, LateEntryLink } from "@/lib/landing/read";
import { PROVIDERS } from "@/lib/shared/links";
import { formatUtcClock, formatUtcDayMonth } from "@/lib/shared/format-time";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { formatCount, formatPercent, formatRate, formatUsd, formatUsdSize } from "@/lib/shared/format";
import { PathSparkline } from "./path-sparkline";

type FindingCardProps = {
  feature: Feature | null;
  /** The backtest page's link to exactly the rule on the card. */
  ruleHref: string;
  /** The same rule's link that also replays one of its headlines step by step. */
  replayHref: string;
  /** The same rule's link that opens on its "entry later" card. */
  lateEntry: LateEntryLink;
  /** The server is still reading the figures after a start: the card says so instead of "no headline". */
  reading: boolean;
};

/** "JUP headlines of importance 20 or more · hold 60 min · $1,000 a trade": the rule the card is about. */
function ruleLine({ rule }: Featured, symbol: string): string {
  return `${symbol} headlines of importance ${rule.minImportance} or more · hold ${rule.holdingMinutes} min · ${formatUsdSize(rule.sizeUsd)} a trade`;
}

/** "13:47 UTC": when the quotes behind today's cost were read. */
function clockOf(iso: string): string {
  return `${formatUtcClock(Math.floor(Date.parse(iso) / MS_PER_SECOND)).slice(0, 5)} UTC`;
}

/** The facts first: how many headlines, the median move over the horizon, and today's round trip with its read time. */
function Facts({ finding }: { finding: Finding }) {
  const move = signedMoveOf(finding.medianMoveBps);
  const quoted = finding.costQuotedAt === null ? "pool model estimate" : `quoted ${clockOf(finding.costQuotedAt)}`;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-metric tabular-nums text-app-ink">
        {formatCount(finding.n, "headline")} · median move {move.percent}{" "}
        <span className="text-app-muted">
          ({move.basis}) in {finding.holdingMinutes} min
        </span>
      </p>
      <p className="text-control tabular-nums text-app-ink">
        Round trip at {formatUsdSize(finding.sizeUsd)} today: {formatRate(finding.medianCostBps)}, {quoted}.{" "}
        <span className="text-app-muted">
          Historical headline returns, tested against current execution quotes. No trades placed.
        </span>
      </p>
    </div>
  );
}

/** What the rule would have made after cost, or what its guard kept the reader out of: a backtest, not a result. */
function Outcome({ featured }: { featured: Featured }) {
  if (featured.kind === "edge") {
    return (
      <p className="text-control tabular-nums text-app-ink">
        In-sample, {formatCount(featured.taken, "trade")} taken in the backtest would have netted{" "}
        <span className="text-app-up">+{formatUsd(featured.netPnlUsd)}</span> after cost
        {featured.hitRate !== null && `, ${formatPercent(featured.hitRate)} of them gaining`}.
      </p>
    );
  }
  if (featured.kind === "guard") {
    return (
      <p className="text-control text-app-ink">
        In-sample, the guard blocks every trade: the median move is inside the cost. Without it, the{" "}
        {formatCount(featured.blocked, "blocked trade")} on {featured.symbol} headlines would have netted{" "}
        {formatUsd(`-${featured.avoidedLossUsd}`)} after fees ({featured.gained} of {featured.blocked} gained).
      </p>
    );
  }
  return null;
}

/** Why the card shows this rule: the best of the landing's test grid after cost, else the page's default rule. */
function WhyThisRule({ featured, symbol }: { featured: Featured; symbol: string }) {
  return (
    <p className="text-caption text-app-muted">
      {featured.kind === "edge"
        ? "Why this rule: the best net after cost of the rules the server tests for this page, each offered token at a few importance levels and holding times."
        : `Why ${symbol}: no rule the server tests for this page (each offered token at a few importance levels and holding times) beat its cost, so the card shows the default rule of Headline orders.`}
    </p>
  );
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
 * The featured rule over the news history: its sample, median move and today's cost first, then what it would have made
 * after cost or what its guard kept the reader out of, and why it is the one shown. Every figure comes from the backtest
 * its link opens.
 */
export function FindingCard({ feature, ruleHref, replayHref, lateEntry, reading }: FindingCardProps) {
  const runLink = (
    <Link
      href={ruleHref}
      className="accent-focus inline-flex h-10 w-fit shrink-0 items-center rounded-control bg-app-accent px-4 text-control font-semibold text-app-on-accent transition-colors duration-150 hover:bg-app-accent/85 active:translate-y-px"
    >
      Run this backtest
    </Link>
  );
  const textLink =
    "accent-focus w-fit text-control font-medium text-app-ink underline underline-offset-2 hover:text-app-accent";
  const replayLink = (
    <Link href={replayHref} className={textLink}>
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
          <Link href={lateEntry.href} className={textLink}>
            Test a {lateEntry.minutes}-minute delay
          </Link>
        </div>
      </div>
      <Facts finding={finding} />
      <Outcome featured={featured} />
      <WhyThisRule featured={featured} symbol={finding.symbol} />
      <p className="text-caption tabular-nums text-app-muted">
        n = {formatCount(finding.n, "headline")} with a price · {formatUtcDayMonth(finding.from)} to{" "}
        {formatUtcDayMonth(finding.to)}
      </p>
      <PathSparkline study={study} priced={finding.n} />
      <Sources finding={finding} />
    </section>
  );
}
