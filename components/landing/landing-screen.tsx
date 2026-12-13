import Link from "next/link";
import type { Audit } from "@/lib/landing/figures";
import { type Landing } from "@/lib/landing/read";
import { PROVIDERS } from "@/lib/links";
import { formatUtcIso } from "@/lib/report/view/format-time";
import { formatCount, formatPercent, formatRate, formatUsd, formatUsdWhole } from "@/lib/format";
import { BPS_SCALE, parseDecimal } from "@/lib/money";
import { ActionCard } from "./action-card";
import { FindingCard } from "./finding-card";

type LandingScreenProps = {
  landing: Landing;
};

const headlines = (count: number) => `${count} ${count === 1 ? "headline" : "headlines"}`;

/** "Memecoin seller paid $149.96 on 30 swaps, 0.80% (79.6 bps) in 29 days". */
/** "CoinGecko data, read 2026-12-12 18:00 UTC", or "recorded" for a recording. */
function sourceLine(provider: string, readAt: string, recorded: boolean): string {
  return `${provider} data, ${recorded ? "recorded" : "read"} ${formatUtcIso(readAt)}`;
}

function auditFigure(audit: Audit): string {
  return `${audit.name ?? "This wallet"} paid ${formatUsd(audit.totalCostUsd)} on ${formatCount(audit.swaps, "swap")}, ${formatRate(audit.costBps)} in ${audit.days} days`;
}

const NO_KEY_LINE = "Every figure names its source and read time. No wallet or key needed to try.";

/** The first screen: what the product is, the finding that shows why, and the three ways in. */
export function LandingScreen({ landing }: LandingScreenProps) {
  const { finding, swap, audit, auditWallet } = landing;
  return (
    <div className="flex flex-col gap-8 pb-4">
      <section className="hero-beams -mx-4 px-4 pt-16 pb-6 text-center md:pt-24">
        <p className="text-control font-medium text-app-muted">Headline orders on Solana</p>
        <h1 className="hero-title mt-4 text-app-ink">
          Trade the <span className="hero-accent">headline</span>.
          <br />
          Keep the move.
        </h1>
        <p className="mx-auto mt-7 max-w-[52ch] text-[17px] leading-[1.55] text-pretty text-app-muted md:text-[19px]">
          Write a rule on news.
          {finding !== null && ` Test it on ${headlines(finding.n)} and CoinGecko minute candles.`}
          {finding === null && " Test it on real headlines and CoinGecko minute candles."} Arm it, and a cost guard
          decides before your wallet signs.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link
            href="/swap"
            className="hero-button accent-focus border border-app-hairline-strong text-app-ink hover:bg-app-chip"
          >
            Open Swap
          </Link>
          <Link
            href={landing.ruleHref}
            className="hero-button accent-focus bg-app-ink text-app-panel hover:scale-[1.02]"
          >
            Run the backtest
          </Link>
        </div>
      </section>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <FindingCard finding={finding} ruleHref={landing.ruleHref} />
        <div className="grid gap-4">
          <ActionCard
            href="/headline"
            title="Backtest a news rule"
            figure={finding === null ? null : `${headlines(finding.n)} of ${finding.symbol} tested`}
            caption="Write the rule, see every trade with its article and candles."
            source={
              finding === null
                ? null
                : sourceLine(
                    `${PROVIDERS.coingecko.name} and ${PROVIDERS.angler.name}`,
                    finding.provenance.readAt,
                    finding.provenance.mode === "demo",
                  )
            }
          />
          <ActionCard
            href="/swap"
            title="Swap with the cost shown first"
            figure={
              swap === null
                ? null
                : `${swap.sizeSol} SOL is ${formatPercent(parseDecimal(swap.shareBps).div(BPS_SCALE))} of the ${swap.poolName} pool`
            }
            caption={
              swap === null
                ? "The swap card shows the expected cost and the pool share before you sign."
                : `Pool liquidity today: ${formatUsdWhole(swap.poolLiquidityUsd)}. The card shows the cost before you sign.`
            }
            source={
              swap === null
                ? null
                : sourceLine(PROVIDERS.coingecko.name, swap.provenance.readAt, swap.provenance.mode === "demo")
            }
          />
          <ActionCard
            href={auditWallet === null ? "/report" : `/report/${auditWallet}`}
            title="Audit a wallet"
            figure={audit === null ? null : auditFigure(audit)}
            caption="Fill price against the market price at that minute, for every swap."
            source={
              audit === null
                ? null
                : `${PROVIDERS.coingecko.name} data, ${audit.recorded ? "recorded" : "read"} ${formatUtcIso(audit.readAt)}`
            }
          />
        </div>
      </div>
      <p className="text-caption text-app-muted">{NO_KEY_LINE}</p>
    </div>
  );
}
