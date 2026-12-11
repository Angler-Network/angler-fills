import { formatPercent, formatRate, formatUsd } from "@/lib/format";
import type { PreTrade } from "@/hooks/use-pre-trade";
import type { PricePool, TradePrices } from "@/lib/pretrade/api";
import { poolPriceAgeText } from "@/lib/pretrade/pool-price-age";
import { gapToken, priceGap } from "@/lib/pretrade/price-gap";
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
  quoteAssets: readonly string[];
};

function poolText(prices: TradePrices, sell: SwapToken, buy: SwapToken): string {
  const { pricePools: pools, provenance } = prices;
  const entries: [string, PricePool | null][] = [
    [sell.symbol, pools.input],
    [buy.symbol, pools.output],
    ["SOL, for the network fee", pools.sol],
  ];
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const [symbol, pool] of entries) {
    if (pool === null || seen.has(pool.address)) continue;
    seen.add(pool.address);
    const dex = pool.dex === null ? "" : `${pool.dex}, `;
    parts.push(`${symbol} in ${pool.name} (${dex}${poolPriceAgeText(pool, provenance.readAt)})`);
  }
  return parts.join("; ");
}

/** Why the pool price and the route differ in time: a recording is old by definition, a live pool price is as old as its last trade. */
function priceAgeSentence(pool: PricePool | null, provenance: TradePrices["provenance"]): string {
  if (provenance.mode === "demo")
    return "The pool price is a recording and the Jupiter quote is live, so the prices differ.";
  if (pool === null || pool.newestCandleTime === null)
    return "The pool price is the pool's last trade, and its age is unknown, so the prices can differ.";
  return `The pool price is the pool's last trade (${poolPriceAgeText(pool, provenance.readAt)}), so the prices differ.`;
}

/** Costs are cents or less on small trades, so they show four places. */
const usd = formatUsd;

export function ExpectedCostSection({ prices, cost, sellToken, buyToken, quoteAssets }: ExpectedCostSectionProps) {
  if (prices.status === "loading" || prices.status === "idle") {
    return (
      <Notice size="caption" announce={false}>
        Reading Coingecko prices…
      </Notice>
    );
  }
  if (prices.status === "error") {
    return (
      <Notice size="caption" announce={false}>
        The cost in USD is unavailable. {prices.message}
      </Notice>
    );
  }
  if (cost === null) return null;
  const unitNotes = [
    prices.data.inputScaledUi && tradePriceUnitText(prices.data.inputScaledUi, sellToken.symbol),
    prices.data.outputScaledUi && tradePriceUnitText(prices.data.outputScaledUi, buyToken.symbol),
  ].filter((note): note is string => Boolean(note));
  if (cost.status === "no_price") {
    const symbols = cost.missing.map((side) => (side === "input" ? sellToken.symbol : buyToken.symbol));
    return (
      <div className="flex flex-col gap-1">
        <Notice size="caption" announce={false}>
          {unitNotes.length > 0
            ? "The cost in USD is unavailable."
            : `The cost in USD is unavailable: Coingecko has no price for ${symbols.join(" and ")}.`}
        </Notice>
        {unitNotes.map((note) => (
          <Notice key={note} size="caption" announce={false}>
            {note}
          </Notice>
        ))}
      </div>
    );
  }
  const { expected, worstCase, networkFee, jupiter } = cost;
  const { routeFees } = jupiter;
  const gap = priceGap(cost);
  const gapSide = gapToken(sellToken, buyToken, quoteAssets);
  const gapSymbol = gapSide.symbol;
  const gapPool = gapSide.mint === sellToken.mint ? prices.data.pricePools.input : prices.data.pricePools.output;
  return (
    <Section title="Expected cost of this trade">
      <StaleNotice
        subject="price"
        read={{ provenance: prices.data.provenance, receivedAt: prices.receivedAt }}
        refreshing={prices.refreshing === true}
      />
      <Row label={`You pay (${sellToken.symbol} at its pool price)`}>{formatUsd(cost.valueInUsd)}</Row>
      <Row label={`You receive (${buyToken.symbol} at its pool price)`}>{formatUsd(expected.valueOutUsd)}</Row>
      <Row label="Price cost against the pool prices (pay minus receive)">{usd(expected.priceCostUsd)}</Row>
      <Row label="Network fee, estimate (base fee only)">
        {networkFee.usd === null ? "unavailable" : usd(networkFee.usd)}
      </Row>
      <Row label="Total expected cost">{`${usd(expected.totalUsd)} (${formatRate(expected.totalBps)})`}</Row>
      {gap !== null && (
        <Notice size="caption" announce={false}>
          {gap.kind === "same"
            ? `The route fills at about the pool price of ${gapSymbol}.`
            : `The route fills ${formatRate(gap.bps)} above the pool price of ${gapSymbol} used here: this is not a discount. The route trades in other pools at the price of now. ${priceAgeSentence(gapPool, prices.data.provenance)} The total counts the price cost as 0, and the worst case is the figure to plan with.`}
        </Notice>
      )}
      <Row label="Worst case, at the minimum received">
        {`${usd(worstCase.totalUsd)} (${formatRate(worstCase.totalBps)})`}
      </Row>
      <Row label={`Jupiter price impact ${formatPercent(jupiter.priceImpact.fraction)} (information)`}>
        {usd(jupiter.priceImpact.usd)}
      </Row>
      <Row label="Jupiter route fees (information)">
        {routeFees.unpricedLegs > 0
          ? `${usd(routeFees.usd)} + ${routeFees.unpricedLegs} not priced`
          : usd(routeFees.usd)}
      </Row>
      {unitNotes.map((note) => (
        <Notice key={note} size="caption" announce={false}>
          {note}
        </Notice>
      ))}
      <SourceNote read={prices.data.provenance}>
        amounts from the Jupiter quote; prices from Coingecko, each token in its default pool:{" "}
        {poolText(prices.data, sellToken, buyToken)}. The network fee is the base fee of
        {` ${networkFee.lamports} lamports only: a priority fee is not included. `}
        Jupiter&apos;s price impact and route fees are already inside the amount you receive, so they are shown for
        information and not added.
      </SourceNote>
    </Section>
  );
}
