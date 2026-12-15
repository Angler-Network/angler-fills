import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TxCheckForm } from "@/components/report/tx/tx-check-form";
import { Card } from "@/components/ui/card";
import { getConfig } from "@/lib/config/config";
import { txSampleOf } from "@/lib/report/env";
import { readSignatureInput } from "@/lib/report/tx/signature-input";

// The sample comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Check one transaction",
  description:
    "Paste a Solana swap signature: what it paid and received, the market price at that minute, and its cost.",
};

type TxCheckPageProps = { searchParams: Promise<{ signature?: string | string[] }> };

/** A pasted signature opens its report; anything else stays in the field with the reason. */
export default async function TxCheckPage({ searchParams }: TxCheckPageProps) {
  const typed = readSignatureInput((await searchParams).signature);
  if (typed.kind === "signature") redirect(`/report/tx/${typed.signature}`);
  return (
    <Card title="Check one transaction" titleId="tx-check-title">
      <p className="text-control text-app-muted">
        Paste the signature of a Solana swap. The page reads the transaction, takes what its signer paid and received
        from the balance changes, and prices both sides at the CoinGecko minute price, as the wallet report does.
      </p>
      <TxCheckForm
        invalidText={typed.kind === "invalid" ? typed.text : null}
        sample={txSampleOf(getConfig().report, getConfig().demoMode)}
      />
    </Card>
  );
}
