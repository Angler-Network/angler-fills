import type { SwapToken } from "@/lib/solana/tokens";
import type { Direction } from "./trade-direction";

type PayTokenControlProps = {
  direction: Direction;
  /** SOL and USDC without the card's token: what a buy can pay with. */
  counters: readonly SwapToken[];
  payToken: SwapToken;
  disabled: boolean;
  onCounterChange: (mint: string) => void;
};

/** The token the pay field spends: a choice of SOL or USDC on a buy, the card's token on a sale. */
export function PayTokenControl({ direction, counters, payToken, disabled, onCounterChange }: PayTokenControlProps) {
  if (direction !== "buy") return <span className="text-control font-semibold text-app-ink">{payToken.symbol}</span>;
  return (
    <select
      aria-label="Token to sell"
      disabled={disabled}
      value={payToken.mint}
      onChange={(event) => onCounterChange(event.target.value)}
      className="h-8 rounded-control bg-app-chip px-2 text-control text-app-ink"
    >
      {counters.map((option) => (
        <option key={option.mint} value={option.mint}>
          {option.symbol}
        </option>
      ))}
    </select>
  );
}
