"use client";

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
import { canSignSwap, chooseSendPath, signAndSendSwap, type Landing } from "@/lib/solana/wallet-send";

type SolanaWalletValue = {
  /** Installed Solana wallets that can connect and sign (and send) a version 0 swap on mainnet. */
  wallets: readonly Wallet[];
  address: string | null;
  connectedName: string | null;
  connect: (wallet: Wallet) => Promise<void>;
  disconnect: () => Promise<void>;
  /**
   * Has the connected account sign a base64 transaction and send it: the wallet sends it itself and `landing.confirm`
   * reads it on our RPC, or, for a wallet that only signs, `landing.relay` has our server send it. Returns the base58
   * signature. Null when no wallet is connected.
   */
  sendSwap: ((transactionBase64: string, landing: Landing) => Promise<string>) | null;
};

const SolanaWalletContext = createContext<SolanaWalletValue | null>(null);

export function useSolanaWallet(): SolanaWalletValue {
  const value = useContext(SolanaWalletContext);
  if (!value) throw new Error("useSolanaWallet must be used inside SolanaWalletProvider.");
  return value;
}

function isUsableWallet(wallet: Wallet): boolean {
  return wallet.chains.includes(SOLANA_CHAIN) && StandardConnect in wallet.features && chooseSendPath(wallet) !== null;
}

function mainnetAccount(accounts: readonly WalletAccount[]): WalletAccount | null {
  return accounts.find(canSignSwap) ?? null;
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

  const sendSwap = useMemo(() => {
    if (!wallet || !account) return null;
    return (transactionBase64: string, landing: Landing) =>
      signAndSendSwap({ wallet, account, transactionBase64, landing });
  }, [wallet, account]);

  const value = useMemo<SolanaWalletValue>(
    () => ({
      wallets,
      address: account?.address ?? null,
      connectedName: wallet?.name ?? null,
      connect,
      disconnect,
      sendSwap,
    }),
    [wallets, account, wallet, connect, disconnect, sendSwap],
  );
  return <SolanaWalletContext.Provider value={value}>{children}</SolanaWalletContext.Provider>;
}
