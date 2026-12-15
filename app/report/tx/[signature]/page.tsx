import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TxReportView } from "@/components/report/tx/tx-report-view";
import { getConfig } from "@/lib/config/config";
import { isSolanaSignature } from "@/lib/solana/transaction/signature";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

type TxReportPageProps = { params: Promise<{ signature: string }> };

export async function generateMetadata({ params }: TxReportPageProps): Promise<Metadata> {
  const { signature } = await params;
  return { title: isSolanaSignature(signature) ? "Transaction report" : "Not a transaction signature" };
}

export default async function TxReportPage({ params }: TxReportPageProps) {
  const { signature } = await params;
  if (!isSolanaSignature(signature)) notFound();
  return <TxReportView signature={signature} demoMode={getConfig().demoMode} />;
}
