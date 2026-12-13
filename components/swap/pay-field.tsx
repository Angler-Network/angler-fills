"use client";

import type { ReactNode } from "react";
import { SourceChip } from "@/components/ui/source-chip";
import type { Provenance } from "@/lib/provenance";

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
  if (balance.status === "loading") return <p className="text-caption text-app-muted">Reading your balance…</p>;
  if (balance.status === "unavailable") return <p className="text-caption text-app-muted">{balance.message}</p>;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-app-muted">
      <span>
        Balance <span className="tabular-nums text-app-ink">{balance.text}</span>
      </span>
      <button
        type="button"
        disabled={disabled || balance.maxDisabled}
        onClick={balance.onMax}
        className="h-6 rounded-control bg-app-chip px-2 font-semibold text-app-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        Max
      </button>
      <SourceChip subject="Balance" provider={SOLANA_RPC} provenance={balance.provenance} />
    </div>
  );
}

/** The amount to sell, the token it is in, and under it the wallet's balance of that token with Max. */
export function PayField({ amountText, disabled, onAmountChange, tokenControl, balance }: PayFieldProps) {
  return (
    <>
      <label htmlFor="swap-amount" className="text-caption text-app-muted">
        You pay
      </label>
      <div className="flex items-center gap-2 accent-focus-box rounded-inset border border-app-field-border bg-app-field p-2">
        <input
          id="swap-amount"
          inputMode="decimal"
          placeholder="0.0"
          autoComplete="off"
          disabled={disabled}
          value={amountText}
          onChange={(event) => onAmountChange(event.target.value.replace(/[^0-9.]/g, ""))}
          className="min-w-0 flex-1 bg-transparent text-metric-lg tabular-nums text-app-ink outline-hidden placeholder:text-app-faint"
        />
        {tokenControl}
      </div>
      <BalanceLine balance={balance} disabled={disabled} />
    </>
  );
}
