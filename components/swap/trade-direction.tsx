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
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        {direction === "buy" ? (
          <p className="text-[13px] font-semibold text-app-ink">
            Buy <span className="text-app-accent">{token.symbol}</span>
          </p>
        ) : (
          <div className="flex items-center gap-2 text-[13px] font-semibold text-app-ink">
            <label htmlFor="swap-receive">You receive</label>
            <select
              id="swap-receive"
              disabled={disabled}
              value={counter.mint}
              onChange={(event) => onCounterChange(event.target.value)}
              className="accent-focus h-7 rounded-lg border border-app-field-border bg-app-field px-2 text-[12px] font-semibold text-app-ink"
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
          className="accent-focus flex h-7 shrink-0 items-center rounded-lg px-2 text-[12px] font-semibold text-app-muted hover:bg-app-chip hover:text-app-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {direction === "buy" ? `Sell ${token.symbol} instead` : `Buy ${token.symbol} instead`}
        </button>
      </div>
      <MintAddress mint={token.mint} />
    </>
  );
}
