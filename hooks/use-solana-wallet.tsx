"use client";

import { getBase58Decoder, getBase64Encoder } from "@solana/kit";
import {
  SolanaSignAndSendTransaction,
  type SolanaSignAndSendTransactionFeature,
} from "@solana/wallet-standard-features";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import {
  StandardConnect,
  StandardDisconnect,
  StandardEvents,
  type StandardConnectFeature,
  type StandardDisconnectFeature,
  type StandardEventsFeature,
} from "@wallet-standard/features";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { SOLANA_CHAIN } from "@/lib/solana/tokens";

type SolanaWalletValue = {
  /** Installed Solana wallets that can connect and sign-and-send on mainnet. */
  wallets: readonly Wallet[];
  address: string | null;
  connectedName: string | null;
  connect: (wallet: Wallet) => Promise<void>;
  disconnect: () => Promise<void>;
  /** Signs a base64 transaction with the connected account, sends it, and returns the base58 signature. Null when no wallet is connected. */
  signAndSend: ((transactionBase64: string) => Promise<string>) | null;
};

const SolanaWalletContext = createContext<SolanaWalletValue | null>(null);

export function useSolanaWallet(): SolanaWalletValue {
  const value = useContext(SolanaWalletContext);
  if (!value) throw new Error("useSolanaWallet must be used inside SolanaWalletProvider.");
  return value;
}

// Jupiter returns version 0 transactions (address lookup tables), which a legacy-only wallet cannot sign.
const REQUIRED_TRANSACTION_VERSION = 0;

function isUsableWallet(wallet: Wallet): boolean {
  if (
    !wallet.chains.includes(SOLANA_CHAIN) ||
    !(StandardConnect in wallet.features) ||
    !(SolanaSignAndSendTransaction in wallet.features)
  ) {
    return false;
  }
  const feature = (wallet.features as SolanaSignAndSendTransactionFeature)[SolanaSignAndSendTransaction];
  return feature.supportedTransactionVersions.includes(REQUIRED_TRANSACTION_VERSION);
}

/** An account the wallet lets this app use on mainnet and sign-and-send with. */
function mainnetAccount(accounts: readonly WalletAccount[]): WalletAccount | null {
  return (
    accounts.find(
      (account) => account.chains.includes(SOLANA_CHAIN) && account.features.includes(SolanaSignAndSendTransaction),
    ) ?? null
  );
}

export function SolanaWalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [account, setAccount] = useState<WalletAccount | null>(null);

  useEffect(() => {
    const registry = getWallets();
    const refresh = () => setWallets(registry.get().filter(isUsableWallet));
    refresh();
    const offRegister = registry.on("register", refresh);
    const offUnregister = registry.on("unregister", refresh);
    return () => {
      offRegister();
      offUnregister();
    };
  }, []);

  // The user can switch or lock accounts inside the wallet: follow it, so the swap never signs for an account the page does not show.
  useEffect(() => {
    if (!wallet || !(StandardEvents in wallet.features)) return;
    return (wallet.features as StandardEventsFeature)[StandardEvents].on("change", ({ accounts }) => {
      if (!accounts) return;
      const next = mainnetAccount(accounts);
      setAccount(next);
      if (!next) setWallet(null);
    });
  }, [wallet]);

  const connect = useCallback(async (next: Wallet) => {
    const { accounts } = await (next.features as StandardConnectFeature)[StandardConnect].connect();
    const mainnet = mainnetAccount(accounts);
    if (!mainnet) throw new Error(`${next.name} returned no Solana mainnet account.`);
    setWallet(next);
    setAccount(mainnet);
  }, []);

  const disconnect = useCallback(async () => {
    if (wallet && StandardDisconnect in wallet.features) {
      await (wallet.features as StandardDisconnectFeature)[StandardDisconnect].disconnect().catch(() => undefined);
    }
    setWallet(null);
    setAccount(null);
  }, [wallet]);

  const signAndSend = useMemo(() => {
    if (!wallet || !account) return null;
    const feature = (wallet.features as SolanaSignAndSendTransactionFeature)[SolanaSignAndSendTransaction];
    return async (transactionBase64: string) => {
      const [output] = await feature.signAndSendTransaction({
        account,
        chain: SOLANA_CHAIN,
        transaction: new Uint8Array(getBase64Encoder().encode(transactionBase64)),
        options: { commitment: "confirmed" },
      });
      if (!output) throw new Error("The wallet returned no signature.");
      return getBase58Decoder().decode(output.signature);
    };
  }, [wallet, account]);

  const value = useMemo<SolanaWalletValue>(
    () => ({
      wallets,
      address: account?.address ?? null,
      connectedName: wallet?.name ?? null,
      connect,
      disconnect,
      signAndSend,
    }),
    [wallets, account, wallet, connect, disconnect, signAndSend],
  );
  return <SolanaWalletContext.Provider value={value}>{children}</SolanaWalletContext.Provider>;
}
