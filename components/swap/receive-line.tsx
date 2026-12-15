import { formatTokenAmount } from "@/lib/shared/format";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { amountOfUnits } from "@/lib/solana/scaled-ui/scaled-ui";
import type { SwapToken } from "@/lib/solana/tokens";
import { bpsToPercent } from "@/lib/swap/quote/slippage";
import { MS_PER_SECOND } from "@/lib/shared/time";

type ReceiveLineProps = {
  quote: JupiterQuote;
  buyToken: SwapToken;
  /** When the quote was fetched, in ms: the multiplier of a scaled token is the one in force then. */
  at: number;
};

/** What the swap pays out, the buy box of the terminal's swap card: the estimate in the size of the amount, and the least it can pay. */
export function ReceiveLine({ quote, buyToken, at }: ReceiveLineProps) {
  const seconds = Math.floor(at / MS_PER_SECOND);
  const receive = amountOfUnits(quote.outAmount, buyToken.decimals, buyToken.scaledUi, seconds);
  const minimum = amountOfUnits(quote.otherAmountThreshold, buyToken.decimals, buyToken.scaledUi, seconds);
  return (
    <div className="flex flex-col gap-2 rounded-inset border border-app-hairline bg-app-chip/30 p-3">
      <p className="text-[12px] text-app-muted">You receive</p>
      {/* A glance figure: six significant digits, grouped. The exact amounts are in the quote's details. */}
      <p className="truncate text-[28px] leading-[34px] font-semibold tabular-nums text-app-ink">
        {formatTokenAmount(receive.ui, buyToken.symbol)}
      </p>
      <p className="text-[12px] tabular-nums text-app-faint">
        {`at least ${formatTokenAmount(minimum.ui, buyToken.symbol)} at ${bpsToPercent(quote.slippageBps)} slippage`}
      </p>
    </div>
  );
}
