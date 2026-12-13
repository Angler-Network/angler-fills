"use client";

import { Wallet } from "lucide-react";
import { useState } from "react";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";
import { shortAddress } from "@/lib/solana/tokens";
import { WalletPicker } from "./wallet-picker";

/** Angler Trade's Connect button: the accent fill and a wallet icon. */
const connectClass =
  "accent-focus inline-flex h-8 items-center gap-2 rounded-lg bg-app-accent px-3.5 text-[13px] font-medium text-app-on-accent transition-colors hover:bg-app-accent/85";
/** Once connected: the address on the card tone with a live dot, and Disconnect beside it. */
const quietClass =
  "accent-focus inline-flex h-8 items-center gap-2 rounded-lg border border-app-hairline-strong bg-app-card/60 px-3 text-[12px] font-medium text-app-ink hover:bg-app-card";

/** The header's wallet control: Connect opens the picker; once connected it shows the address and Disconnect. */
export function WalletButton() {
  const { wallets, address, connect, disconnect } = useSolanaWallet();
  const [open, setOpen] = useState(false);
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (address) {
    return (
      <div className="flex items-center gap-2">
        <span className={quietClass} title={address}>
          <span aria-hidden className="size-1.5 rounded-full bg-app-up" />
          <span className="font-mono tabular-nums">{shortAddress(address)}</span>
        </span>
        <button type="button" onClick={() => void disconnect()} className={quietClass}>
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
      <button type="button" onClick={() => setOpen(true)} className={connectClass}>
        <Wallet className="size-4" aria-hidden />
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
