"use client";

import { useState } from "react";

type MintAddressProps = {
  mint: string;
};

type CopyState = "idle" | "copied" | "failed";

const COPY_LABELS: Record<CopyState, string> = { idle: "Copy", copied: "Copied", failed: "Copy failed" };

/** The full mint, so a look-alike token with the same symbol or the same first and last characters is visible. */
export function MintAddress({ mint }: MintAddressProps) {
  const [copy, setCopy] = useState<CopyState>("idle");

  async function copyMint() {
    try {
      await navigator.clipboard.writeText(mint);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <div className="flex items-start gap-2 text-caption">
      <span className="shrink-0 text-app-muted">Mint</span>
      <code className="min-w-0 flex-1 break-all font-mono text-app-ink">{mint}</code>
      <button
        type="button"
        onClick={() => void copyMint()}
        aria-label="Copy the token mint address"
        className="h-6 shrink-0 rounded-control bg-app-chip px-2 font-semibold text-app-muted hover:text-app-ink"
      >
        {COPY_LABELS[copy]}
      </button>
    </div>
  );
}
