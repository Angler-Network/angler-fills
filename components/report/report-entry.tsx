"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSolanaWallet } from "@/hooks/use-solana-wallet";

/** The report of the connected wallet: opens it once a wallet is connected, and asks for one until then. */
export function ReportEntry() {
  const { address } = useSolanaWallet();
  const router = useRouter();

  useEffect(() => {
    if (address) router.replace(`/report/${address}`);
  }, [address, router]);

  return (
    <section className="rounded-card bg-app-card p-4">
      <h1 className="text-title">Execution report</h1>
      <p className="text-body text-app-muted">
        {address ? "Opening your report." : "Connect a wallet to see what its swaps cost."}
      </p>
    </section>
  );
}
