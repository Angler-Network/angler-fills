import { type Landing } from "@/lib/landing/read";
import { formatPercent, formatUsd, formatUsdWhole } from "@/lib/format";
import { BPS_SCALE, parseDecimal } from "@/lib/money";
import { ActionCard } from "./action-card";
import { FindingCard } from "./finding-card";

type LandingScreenProps = {
  landing: Landing;
};

const headlines = (count: number) => `${count} ${count === 1 ? "headline" : "headlines"}`;

const NO_KEY_LINE = "Every figure names its source and read time. No wallet or key needed to try.";

/** The first screen: what the product is, the finding that shows why, and the three ways in. */
export function LandingScreen({ landing }: LandingScreenProps) {
  const { finding, swap, audit, auditWallet } = landing;
  return (
    <div className="flex flex-col gap-8 py-4">
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <p className="text-caption uppercase tracking-widest text-app-muted">Headline Orders on Solana</p>
          <h1 className="text-display text-app-ink">
            Trade the headline.
            <br />
            Keep the move.
          </h1>
          <p className="max-w-xl text-title font-normal text-app-muted">
            Write a rule on news.
            {finding !== null && ` Test it on ${headlines(finding.n)} and CoinGecko minute candles.`}
            {finding === null && " Test it on real headlines and CoinGecko minute candles."} Arm it, and a cost guard
            decides before your wallet signs.
          </p>
        </div>
        <FindingCard finding={finding} ruleHref={landing.ruleHref} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <ActionCard
          href="/headline"
          title="Backtest a news rule"
          figure={finding === null ? null : `${headlines(finding.n)} of ${finding.symbol} tested`}
          caption="Write the rule, see every trade with its article and candles."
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
        />
        <ActionCard
          href={auditWallet === null ? "/report" : `/report/${auditWallet}`}
          title="Audit a wallet"
          figure={audit === null ? null : `This one paid ${formatUsd(audit.totalCostUsd)} in ${audit.days} days`}
          caption="Fill price against the market price at that minute, for every swap."
        />
      </div>
      <p className="text-caption text-app-muted">{NO_KEY_LINE}</p>
    </div>
  );
}
