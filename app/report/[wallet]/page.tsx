import { isAddress } from "@solana/kit";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/report/report-view";
import { getConfig } from "@/lib/config";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

type WalletReportPageProps = {
  params: Promise<{ wallet: string }>;
};

export default async function WalletReportPage({ params }: WalletReportPageProps) {
  const { wallet } = await params;
  if (!isAddress(wallet)) notFound();
  return <ReportView wallet={wallet} demoMode={getConfig().demoMode} />;
}
