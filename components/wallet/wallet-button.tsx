"use client";

import { useState } from "react";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";
import { shortAddress } from "@/lib/solana/tokens";
import { WalletPicker } from "./wallet-picker";

const buttonClass =
  "h-8 rounded-control border border-app-hairline-strong bg-app-chip px-3 text-control text-app-ink hover:border-app-ring";

/** The header's wallet control: Connect opens the picker; once connected it shows the address and Disconnect. */
export function WalletButton() {
  const { wallets, address, connect, disconnect } = useSolanaWallet();
  const [open, setOpen] = useState(false);
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (address) {
    return (
      <div className="flex items-center gap-2">
        <span className="font-mono text-control text-app-ink" title={address}>
          {shortAddress(address)}
        </span>
        <button type="button" onClick={() => void disconnect()} className={buttonClass}>
          Disconnect
        </button>
      </div>
    );
  }

  const select = async (name: string) => {
    const wallet = wallets.find((entry) => entry.name === name);
    if (!wallet) return;
    setPendingName(name);
    setError(null);
    try {
      await connect(wallet);
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `Could not connect ${name}.`);
    } finally {
      setPendingName(null);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass}>
        Connect wallet
      </button>
      {open && (
        <WalletPicker
          wallets={wallets}
          pendingName={pendingName}
          error={error}
          onSelect={(name) => void select(name)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
