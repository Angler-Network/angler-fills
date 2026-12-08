import { formatBps } from "@/lib/money";
import type { OwnTokenCost } from "@/lib/pretrade/own-cost";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { SourceNote } from "./source-note";

type OwnCostSectionProps = {
  own: OwnTokenCost | null;
  buyToken: SwapToken;
};

/** Shows nothing without a wallet or without past swaps in this token. */
export function OwnCostSection({ own, buyToken }: OwnCostSectionProps) {
  if (own === null) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-label font-semibold text-app-ink">Your past cost on {buyToken.symbol}</h3>
      <Row label={`Average over ${own.swaps} ${own.swaps === 1 ? "swap" : "swaps"}`}>{formatBps(own.costBps)}</Row>
      <SourceNote>
        your execution report: total cost over total value in, priced from Coingecko minute candles and Solana
        transactions.
      </SourceNote>
    </div>
  );
}
