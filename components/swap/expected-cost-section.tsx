import { fractionToPercent } from "@/lib/base-units";
import { formatBps, formatUsd } from "@/lib/money";
import type { PreTrade } from "@/hooks/use-pre-trade";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { SourceNote } from "./source-note";

type ExpectedCostSectionProps = {
  prices: PreTrade["prices"];
  cost: PreTrade["cost"];
  sellToken: SwapToken;
  buyToken: SwapToken;
};

/** Costs are cents or less on small trades, so they show four places. */
const COST_USD_PLACES = 4;
const usd = (value: string) => formatUsd(value, COST_USD_PLACES);

export function ExpectedCostSection({ prices, cost, sellToken, buyToken }: ExpectedCostSectionProps) {
  if (prices.status === "loading" || prices.status === "idle") {
    return <p className="text-label text-app-muted">Reading Coingecko prices…</p>;
  }
  if (prices.status === "error") {
    return (
      <p className="text-label text-app-muted">The cost in USD is unavailable: Coingecko prices could not be read.</p>
    );
  }
  if (cost === null) return null;
  if (cost.status === "no_price") {
    const symbols = cost.missing.map((side) => (side === "input" ? sellToken.symbol : buyToken.symbol));
    return (
      <p className="text-label text-app-muted">
        The cost in USD is unavailable: Coingecko has no price for {symbols.join(" and ")}.
      </p>
    );
  }
  const { expected, worstCase, networkFee, jupiter } = cost;
  const { routeFees } = jupiter;
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-label font-semibold text-app-ink">Expected cost of this trade</h3>
      <Row label={`You pay (${sellToken.symbol} at Coingecko price)`}>{formatUsd(cost.valueInUsd)}</Row>
      <Row label={`You receive (${buyToken.symbol} at Coingecko price)`}>{formatUsd(expected.valueOutUsd)}</Row>
      <Row label="Price cost (pay minus receive)">{usd(expected.priceCostUsd)}</Row>
      <Row label="Network fee, estimate (base fee only)">
        {networkFee.usd === null ? "unavailable" : usd(networkFee.usd)}
      </Row>
      <Row label="Total expected cost">{`${usd(expected.totalUsd)} (${formatBps(expected.totalBps)})`}</Row>
      <Row label="Worst case, at the minimum received">
        {`${usd(worstCase.totalUsd)} (${formatBps(worstCase.totalBps)})`}
      </Row>
      <Row label={`Jupiter price impact ${fractionToPercent(jupiter.priceImpact.fraction)}% (information)`}>
        {usd(jupiter.priceImpact.usd)}
      </Row>
      <Row label="Jupiter route fees (information)">
        {routeFees.unpricedLegs > 0
          ? `${usd(routeFees.usd)} + ${routeFees.unpricedLegs} not priced`
          : usd(routeFees.usd)}
      </Row>
      <SourceNote asOf={prices.data.asOf}>
        amounts from the Jupiter quote; token and SOL prices from Coingecko. The network fee is the base fee of
        {` ${networkFee.lamports} lamports only: a priority fee is not included. `}
        Jupiter&apos;s price impact and route fees are already inside the amount you receive, so they are shown for
        information and not added.
      </SourceNote>
    </div>
  );
}
