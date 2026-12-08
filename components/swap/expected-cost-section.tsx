import { formatBps, formatUsd } from "@/lib/money";
import { fractionToPercent } from "@/lib/base-units";
import type { PreTrade } from "@/hooks/use-pre-trade";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { SourceNote } from "./source-note";

type ExpectedCostSectionProps = {
  prices: PreTrade["prices"];
  cost: PreTrade["cost"];
  sellToken: SwapToken;
};

/** Costs are cents or less on small trades, so they show four places. */
const COST_USD_PLACES = 4;
const usd = (value: string) => formatUsd(value, COST_USD_PLACES);

export function ExpectedCostSection({ prices, cost, sellToken }: ExpectedCostSectionProps) {
  if (prices.status === "loading" || prices.status === "idle") {
    return <p className="text-label text-app-muted">Reading Coingecko prices…</p>;
  }
  if (prices.status === "error") {
    return (
      <p className="text-label text-app-muted">The cost in USD is unavailable: Coingecko prices could not be read.</p>
    );
  }
  if (cost === null) return null;
  if (cost.status === "no_input_price") {
    return (
      <p className="text-label text-app-muted">
        The cost in USD is unavailable: Coingecko has no price for {sellToken.symbol}.
      </p>
    );
  }
  const { networkFee, routeFees } = cost;
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-label font-semibold text-app-ink">Expected cost of this trade</h3>
      <Row label={`Trade value (${sellToken.symbol} at Coingecko price)`}>{formatUsd(cost.valueInUsd)}</Row>
      <Row label={`Price impact ${fractionToPercent(cost.priceImpact.fraction)}%`}>{usd(cost.priceImpact.usd)}</Row>
      <Row label="Route fees">
        {routeFees.unpricedLegs > 0
          ? `${usd(routeFees.usd)} + ${routeFees.unpricedLegs} not priced`
          : usd(routeFees.usd)}
      </Row>
      <Row label={`Network fee, estimate (${networkFee.lamports} lamports)`}>
        {networkFee.usd === null ? "unavailable" : usd(networkFee.usd)}
      </Row>
      <Row label="Total">{`${usd(cost.totalUsd)} (${formatBps(cost.totalBps)})`}</Row>
      <SourceNote asOf={prices.data.asOf}>
        price impact and route fees from the Jupiter quote; token and SOL prices from Coingecko. The network fee is the
        base fee: a priority fee is not included. Jupiter may count some pool fees inside its price impact.
      </SourceNote>
    </div>
  );
}
