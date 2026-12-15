import type { Rule } from "@/lib/headline/types";
import { ButtonLink } from "@/components/ui/button";
import type { Audit } from "@/lib/landing/figures";
import { type Landing } from "@/lib/landing/read";
import { PROVIDERS } from "@/lib/shared/links";
import { formatUtcIso } from "@/lib/shared/format-time";
import { formatCount, formatPercent, formatRate, formatUsd, formatUsdWhole } from "@/lib/shared/format";
import { BPS_SCALE, parseDecimal } from "@/lib/shared/money";
import { FindingCard } from "./finding-card";
import { MarketsTable } from "./markets-table";
import { type WayIn, WaysPanel } from "./ways-panel";

type LandingScreenProps = {
  landing: Landing;
  /** The rule each token of the table opens, without its token: the page's defaults. */
  tokenRule: Omit<Rule, "token">;
};

const headlines = (count: number) => `${count} ${count === 1 ? "headline" : "headlines"}`;

/** "CoinGecko data, read 2026-12-12 18:00 UTC", or "recorded" for a recording. */
function sourceLine(provider: string, readAt: string, recorded: boolean): string {
  return `${provider} data, ${recorded ? "recorded" : "read"} ${formatUtcIso(readAt)}`;
}

/** "Memecoin seller paid $149.96 on 30 swaps, 0.80% (79.6 bps) in 29 days". */
function auditFigure(audit: Audit): string {
  return `${audit.name ?? "This wallet"} paid ${formatUsd(audit.totalCostUsd)} on ${formatCount(audit.swaps, "swap")}, ${formatRate(audit.costBps)} in ${audit.days} days`;
}

function waysOf({ feature, swap, audit, auditWallet }: Landing): WayIn[] {
  const finding = feature?.finding ?? null;
  return [
    {
      href: "/headline",
      title: "Backtest a news rule",
      figure: finding === null ? null : `${headlines(finding.n)} of ${finding.symbol} tested`,
      caption: "Write the rule, see every trade with its article and candles.",
      source:
        finding === null
          ? null
          : sourceLine(
              `${PROVIDERS.coingecko.name} and ${PROVIDERS.angler.name}`,
              finding.provenance.readAt,
              finding.provenance.mode === "demo",
            ),
    },
    {
      href: "/swap",
      title: "Swap with the cost shown first",
      figure:
        swap === null
          ? null
          : `${swap.sizeSol} SOL is ${formatPercent(parseDecimal(swap.shareBps).div(BPS_SCALE))} of the ${swap.poolName} pool, liquidity ${formatUsdWhole(swap.poolLiquidityUsd)} today`,
      caption: "The swap card shows the expected cost and the pool share before you sign.",
      source:
        swap === null
          ? null
          : sourceLine(PROVIDERS.coingecko.name, swap.provenance.readAt, swap.provenance.mode === "demo"),
    },
    {
      href: auditWallet === null ? "/report" : `/report/${auditWallet}`,
      title: "Audit a wallet",
      figure: audit === null ? null : auditFigure(audit),
      caption: "Fill price against the market price at that minute, for every swap.",
      source: audit === null ? null : sourceLine(PROVIDERS.coingecko.name, audit.readAt, audit.recorded),
    },
    {
      href: "/report/tx",
      title: "Check one transaction",
      figure: null,
      caption: "Paste a swap signature: what it paid and received, against the market price at that minute.",
      source: null,
    },
  ];
}

const NO_KEY_LINE = "Every figure names its source and read time. No wallet or key needed to try.";

/** The first screen: what the product is, the featured rule, the ways in and the tokens with headlines. */
export function LandingScreen({ landing, tokenRule }: LandingScreenProps) {
  const finding = landing.feature?.finding ?? null;
  return (
    <div className="flex flex-col gap-6 pb-4">
      {/* A compact card, as on Angler Trade: the product sits right under it, above the fold. */}
      <section className="hero-beams overflow-hidden rounded-card border border-app-hairline shadow-card px-6 py-7 md:px-8 md:py-10">
        <p className="text-[12px] font-medium text-app-muted">Headline orders on Solana</p>
        <h1 className="hero-title mt-2 text-app-ink">
          Trade the <span className="hero-accent">headline</span>. Keep the move.
        </h1>
        <p className="mt-3 max-w-[120ch] text-[14px] leading-[1.5] text-pretty text-app-muted">
          Write a rule on news.
          {finding !== null && ` Test it on ${headlines(finding.n)} and CoinGecko minute candles.`}
          {finding === null && " Test it on real headlines and CoinGecko minute candles."} Arm it, and a cost guard
          decides before your wallet signs.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <ButtonLink variant="primary" href={landing.ruleHref}>
            Run the backtest
          </ButtonLink>
          <ButtonLink variant="secondary" href="/swap">
            Open Swap
          </ButtonLink>
        </div>
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <FindingCard
          feature={landing.feature}
          ruleHref={landing.ruleHref}
          replayHref={landing.replayHref}
          lateEntry={landing.lateEntry}
          reading={landing.reading}
        />
        <WaysPanel ways={waysOf(landing)} />
      </div>
      <MarketsTable markets={landing.markets} rule={tokenRule} />
      <p className="text-caption text-app-muted">{NO_KEY_LINE}</p>
    </div>
  );
}
