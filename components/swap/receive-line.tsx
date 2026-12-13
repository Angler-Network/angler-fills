import type { JupiterQuote } from "@/lib/jupiter/schema";
import { amountOfUnits } from "@/lib/solana/scaled-ui";
import type { SwapToken } from "@/lib/solana/tokens";
import { bpsToPercent } from "@/lib/swap/slippage";
import { MS_PER_SECOND } from "@/lib/time";

type ReceiveLineProps = {
  quote: JupiterQuote;
  buyToken: SwapToken;
  /** When the quote was fetched, in ms: the multiplier of a scaled token is the one in force then. */
  at: number;
};

/** What the swap pays out, under the amount: the estimate in the size of the amount, and the least it can pay. */
export function ReceiveLine({ quote, buyToken, at }: ReceiveLineProps) {
  const seconds = Math.floor(at / MS_PER_SECOND);
  const receive = amountOfUnits(quote.outAmount, buyToken.decimals, buyToken.scaledUi, seconds);
  const minimum = amountOfUnits(quote.otherAmountThreshold, buyToken.decimals, buyToken.scaledUi, seconds);
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-caption text-app-muted">You receive</p>
      <p className="text-metric-lg tabular-nums text-app-ink">{`${receive.ui} ${buyToken.symbol}`}</p>
      <p className="text-caption tabular-nums text-app-muted">
        {`at least ${minimum.ui} ${buyToken.symbol} at ${bpsToPercent(quote.slippageBps)} slippage`}
      </p>
    </div>
  );
}
