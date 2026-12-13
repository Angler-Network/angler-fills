import { formatPercent, formatRate, formatTokenAmount, formatUsd, formatInteger } from "@/lib/format";
import type { PreTrade } from "@/hooks/use-pre-trade";
import type { QuoteAmounts } from "@/lib/jupiter/quoted-cost";
import { Money } from "@/lib/money";
import { tradePriceUnitText } from "@/lib/solana/scaled-unit";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { Section } from "./section";
import { SourceNote } from "./source-note";
import { Notice } from "@/components/ui/notice";
import { StaleNotice } from "@/components/ui/stale-notice";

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

/**
 * Every figure of the cost strip with its inputs: the rate at the trade's size and at about one dollar, both from
 * Jupiter, the share the size loses, the network fee and the worst case. A Coingecko price only turns the share into
 * dollars and sizes the reference quote.
 */
export function ExpectedCostSection({ prices, cost, sellToken, buyToken }: ExpectedCostSectionProps) {
  if (cost?.status !== "priced" || prices.status !== "ready") return <Waiting prices={prices} cost={cost} />;
  const { expected, worstCase, networkFee } = cost;
  const unitNotes = [
    prices.data.inputScaledUi && tradePriceUnitText(prices.data.inputScaledUi, sellToken.symbol),
    prices.data.outputScaledUi && tradePriceUnitText(prices.data.outputScaledUi, buyToken.symbol),
  ].filter((note): note is string => Boolean(note));
  return (
    <Section title="Expected cost of this trade">
      <StaleNotice
        subject="price"
        read={{ provenance: prices.data.provenance, receivedAt: prices.receivedAt }}
        refreshing={prices.refreshing === true}
      />
      <Row label="Rate at your size (Jupiter)">{rateText(cost.size, sellToken, buyToken)}</Row>
      <Row label="Rate at about $1 (Jupiter, reference)">{rateText(cost.reference, sellToken, buyToken)}</Row>
      <Row label={`Value of the trade (${sellToken.symbol} at its Coingecko price)`}>
        {cost.valueInUsd === null ? "unavailable" : formatUsd(cost.valueInUsd)}
      </Row>
      <Row label="Size cost (the rate your size loses)">{figureText(expected.sizeUsd, expected.sizeBps)}</Row>
      <Row label="Network fee, estimate (base fee only)">
        {networkFee.usd === null ? "unavailable" : formatUsd(networkFee.usd)}
      </Row>
      <Row label="Total expected cost">{figureText(expected.totalUsd, expected.totalBps)}</Row>
      <Row label="Worst case, at the minimum received">{figureText(worstCase.totalUsd, worstCase.totalBps)}</Row>
      <Row label="Jupiter price impact (information)">{formatPercent(cost.priceImpactFraction)}</Row>
      {unitNotes.map((note) => (
        <Notice key={note} size="caption" announce={false}>
          {note}
        </Notice>
      ))}
      <SourceNote read={prices.data.provenance}>
        both rates from Jupiter quotes of the same pair, so no pool price enters the cost: size cost = 1 − rate at your
        size ÷ rate at about $1, never below 0. The {sellToken.symbol} price from Coingecko turns it into dollars and
        sizes the reference quote. The network fee is the base fee of {formatInteger(Number(networkFee.lamports))}{" "}
        lamports only: a priority fee is not included. Jupiter&apos;s price impact is already inside the amount you
        receive, so it is shown for information and not added.
      </SourceNote>
    </Section>
  );
}
