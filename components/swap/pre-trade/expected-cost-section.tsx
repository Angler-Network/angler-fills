import { formatPercent, formatRate, formatTokenAmount, formatUsd, formatInteger } from "@/lib/shared/format";
import type { PreTrade } from "@/hooks/swap/use-pre-trade";
import type { QuoteAmounts } from "@/lib/jupiter/quoted-cost";
import { Money } from "@/lib/shared/money";
import { tradePriceUnitText } from "@/lib/solana/scaled-ui/scaled-unit";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { Section } from "./section";
import { SourceNote } from "./source-note";
import { Notice } from "@/components/ui/notice";
import { StaleNotice } from "@/components/swap/pre-trade/stale-notice";

type ExpectedCostSectionProps = {
  prices: PreTrade["prices"];
  cost: PreTrade["cost"];
  sellToken: SwapToken;
  buyToken: SwapToken;
};

/** "1 SOL = 294.12 JUP": the rate of a quote in whole tokens. */
function rateText(quote: QuoteAmounts, sell: SwapToken, buy: SwapToken): string {
  const units = (amount: string, decimals: number) => new Money(amount).div(new Money(10).pow(decimals));
  const rate = units(quote.outAmount, buy.decimals).div(units(quote.inAmount, sell.decimals));
  return `1 ${sell.symbol} = ${formatTokenAmount(rate, buy.symbol)}`;
}

/** "$0.80 (80.0 bps)", or the rate alone without a value in USD. */
function figureText(usd: string | null, bps: string): string {
  return usd === null ? formatRate(bps) : `${formatUsd(usd)} (${formatRate(bps)})`;
}

function Waiting({ prices, cost }: Pick<ExpectedCostSectionProps, "prices" | "cost">) {
  if (prices.status === "error") {
    return (
      <Notice size="caption" announce={false}>
        The cost is unavailable. {prices.message}
      </Notice>
    );
  }
  if (cost?.status === "no_price") {
    return (
      <Notice size="caption" announce={false}>
        The cost is unavailable: the reference quote is sized in dollars, and Coingecko has no price for the token you
        pay with.
      </Notice>
    );
  }
  if (cost?.status === "reference_failed") {
    return (
      <Notice size="caption" announce={false}>
        The cost is unavailable: the reference quote could not be read. {cost.message}
      </Notice>
    );
  }
  return (
    <Notice size="caption" announce={false}>
      Reading the reference quote…
    </Notice>
  );
}

/** "1 SOL = 294.12 JUP" for the arrival mid, a rate in base units of the output per base unit of the input. */
function midText(midRate: string, sell: SwapToken, buy: SwapToken): string {
  const rate = new Money(midRate).times(new Money(10).pow(sell.decimals - buy.decimals));
  return `1 ${sell.symbol} = ${formatTokenAmount(rate, buy.symbol)}`;
}

/**
 * Every figure of the cost strip with its inputs: the rate at the trade's size, the two $1 reference rates and the
 * arrival mid between them, all from Jupiter, the three parts of the cost, the network fee and the worst case. A
 * Coingecko price only turns the shares into dollars and sizes the reference quotes.
 */
export function ExpectedCostSection({ prices, cost, sellToken, buyToken }: ExpectedCostSectionProps) {
  if (cost?.status !== "priced" || prices.status !== "ready") return <Waiting prices={prices} cost={cost} />;
  const { expected, worstCase, networkFee } = cost;
  const unitNotes = [
    prices.data.inputScaledUi && tradePriceUnitText(prices.data.inputScaledUi, sellToken.symbol),
    prices.data.outputScaledUi && tradePriceUnitText(prices.data.outputScaledUi, buyToken.symbol),
  ].filter((note): note is string => Boolean(note));
  const share = (bps: string) =>
    cost.valueInUsd === null
      ? formatRate(bps)
      : figureText(new Money(cost.valueInUsd).times(bps).div(10000).toString(), bps);
  return (
    <Section title="Expected cost of this trade">
      <StaleNotice
        subject="price"
        read={{ provenance: prices.data.provenance, receivedAt: prices.receivedAt }}
        refreshing={prices.refreshing === true}
      />
      <Row label="Rate at your size (Jupiter)">{rateText(cost.size, sellToken, buyToken)}</Row>
      <Row label="Rate at about $1, this way (Jupiter)">{rateText(cost.reference, sellToken, buyToken)}</Row>
      <Row label="Rate at about $1, the other way (Jupiter)">{rateText(cost.sellReference, buyToken, sellToken)}</Row>
      <Row label="Arrival mid (between the two $1 rates)">{midText(cost.midRate, sellToken, buyToken)}</Row>
      <Row label={`Value of the trade (${sellToken.symbol} at its Coingecko price)`}>
        {cost.valueInUsd === null ? "unavailable" : formatUsd(cost.valueInUsd)}
      </Row>
      <Row label="Size impact (against the $1 rate)">{share(expected.impactBps)}</Row>
      <Row label="Pool fees and spread (the $1 rate against the mid)">{share(expected.spreadBps)}</Row>
      <Row label="Network fee, base and priority">
        {networkFee.usd === null
          ? "unavailable"
          : `${formatUsd(networkFee.usd)} (${formatInteger(networkFee.baseLamports)} + ${formatInteger(networkFee.priorityLamports)} lamports)`}
      </Row>
      <Row label="Total, all in">{figureText(expected.totalUsd, expected.totalBps)}</Row>
      <Row label="Worst case, at the minimum received">{figureText(worstCase.totalUsd, worstCase.totalBps)}</Row>
      <Row label="Jupiter price impact (information)">{formatPercent(cost.priceImpactFraction)}</Row>
      {unitNotes.map((note) => (
        <Notice key={note} size="caption" announce={false}>
          {note}
        </Notice>
      ))}
      <SourceNote read={prices.data.provenance}>
        all from Jupiter quotes of the same pair, so no pool price enters the cost. The arrival mid is the geometric
        mean of the $1 rate this way and the other way; total = 1 − rate at your size ÷ mid, never below 0, which holds
        the size impact and the route&apos;s pool fees and spread. The network fee is the base fee plus the priority fee
        the swap build adds: the percentile of the recent fees on the route&apos;s pools at the swap&apos;s unit floor
        (a heavier route gets a higher limit when it is built). The {sellToken.symbol} price from Coingecko turns the
        shares into dollars and sizes the reference quotes. The guard and the backtest count a swap the same way.
      </SourceNote>
    </Section>
  );
}
