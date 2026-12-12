import type { SwapToken } from "@/lib/solana/tokens";
import { MintAddress } from "./mint-address";

export type Direction = "buy" | "sell";

type TradeDirectionProps = {
  direction: Direction;
  /** The token the card is about. */
  token: SwapToken;
  /** SOL and USDC: what the token is bought with or sold for. */
  counters: readonly SwapToken[];
  counter: SwapToken;
  disabled: boolean;
  onFlip: () => void;
  onCounterChange: (mint: string) => void;
};

/** Under the pay field: what the card receives, the flip between buying and selling, and the mint of the token. */
export function TradeDirection({
  direction,
  token,
  counters,
  counter,
  disabled,
  onFlip,
  onCounterChange,
}: TradeDirectionProps) {
  const next = direction === "buy" ? "sell" : "buy";
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        {direction === "buy" ? (
          <p className="text-caption text-app-muted">
            You buy <span className="font-semibold text-app-ink">{token.symbol}</span>
          </p>
        ) : (
          <div className="flex items-center gap-2 text-caption text-app-muted">
            <label htmlFor="swap-receive">You receive</label>
            <select
              id="swap-receive"
              disabled={disabled}
              value={counter.mint}
              onChange={(event) => onCounterChange(event.target.value)}
              className="h-8 rounded-control bg-app-chip px-2 text-body text-app-ink"
            >
              {counters.map((option) => (
                <option key={option.mint} value={option.mint}>
                  {option.symbol}
                </option>
              ))}
            </select>
          </div>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={onFlip}
          aria-label={`Flip to ${next} ${token.symbol}`}
          className="h-8 shrink-0 rounded-control bg-app-chip px-3 text-caption font-semibold text-app-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {direction === "buy" ? "Sell instead" : "Buy instead"}
        </button>
      </div>
      <MintAddress mint={token.mint} />
    </>
  );
}
