"use client";

import type { ReactNode } from "react";
import { SourceChip } from "@/components/ui/source-chip";
import type { Provenance } from "@/lib/shared/provenance";
import type { QueryState } from "@/hooks/use-api-query";
import { balanceText, maxAmountText, type Holding } from "@/lib/swap/balance";
import type { BalanceAnswer } from "@/lib/swap/balance-api";

/** What the pay field says about the wallet's holding of the token it sells. */
export type BalanceView =
  | { status: "none" }
  | { status: "loading" }
  | { status: "unavailable"; message: string }
  | {
      status: "ready";
      /** The balance and its symbol, as printed. */
      text: string;
      provenance: Provenance;
      onMax: () => void;
      /** Nothing to sell: Max would put a zero in the field. */
      maxDisabled: boolean;
    };

/** The balance line of a holding: none without a wallet, then loading, unavailable or the amount with Max. */
export function balanceViewOf(
  address: string | null,
  balance: QueryState<BalanceAnswer>,
  holding: Holding | null,
  symbol: string,
  onAmount: (text: string) => void,
): BalanceView {
  if (address === null) return { status: "none" };
  if (holding && balance.status === "ready") {
    return {
      status: "ready",
      text: `${balanceText(holding)} ${symbol}`,
      provenance: balance.data.provenance,
      onMax: () => onAmount(maxAmountText(holding)),
      maxDisabled: maxAmountText(holding) === "0",
    };
  }
  if (balance.status === "error") return { status: "unavailable", message: balance.message };
  return { status: "loading" };
}

type PayFieldProps = {
  amountText: string;
  disabled: boolean;
  onAmountChange: (text: string) => void;
  /** What is paid with: a list to pick from when buying, the token itself when selling. */
  tokenControl: ReactNode;
  balance: BalanceView;
};

const SOLANA_RPC = { name: "Solana RPC" } as const;

function BalanceLine({ balance, disabled }: { balance: BalanceView; disabled: boolean }) {
  if (balance.status === "none") return null;
  if (balance.status === "loading") return <p className="text-[12px] text-app-faint">Reading your balance…</p>;
  if (balance.status === "unavailable") return <p className="text-[12px] text-app-faint">{balance.message}</p>;
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-app-faint">
      <span className="mr-auto">
        Balance <span className="tabular-nums text-app-muted">{balance.text}</span>
      </span>
      <button
        type="button"
        disabled={disabled || balance.maxDisabled}
        onClick={balance.onMax}
        className="accent-focus h-6 rounded-full bg-app-chip px-2 text-[11px] font-semibold text-app-muted hover:text-app-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        Max
      </button>
      <SourceChip subject="Balance" provider={SOLANA_RPC} provenance={balance.provenance} />
    </div>
  );
}

/**
 * The amount to sell, the token it is in, and under it the wallet's balance of that token with Max: the sell box of
 * the Angler terminal's swap card.
 */
export function PayField({ amountText, disabled, onAmountChange, tokenControl, balance }: PayFieldProps) {
  return (
    <div className="accent-focus-box flex flex-col gap-2 rounded-inset border border-app-hairline bg-app-chip/30 p-3">
      <label htmlFor="swap-amount" className="text-[12px] text-app-muted">
        You pay
      </label>
      <div className="flex items-center gap-2">
        <input
          id="swap-amount"
          inputMode="decimal"
          placeholder="0.0"
          autoComplete="off"
          disabled={disabled}
          value={amountText}
          onChange={(event) => onAmountChange(event.target.value.replace(/[^0-9.]/g, ""))}
          className="min-w-0 flex-1 bg-transparent text-[28px] leading-[34px] font-semibold tabular-nums text-app-ink outline-hidden placeholder:text-app-faint focus-visible:shadow-none"
        />
        {tokenControl}
      </div>
      <BalanceLine balance={balance} disabled={disabled} />
    </div>
  );
}
