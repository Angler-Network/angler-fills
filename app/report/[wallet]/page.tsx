import { isAddress } from "@solana/kit";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/report/report-view";

type WalletReportPageProps = {
  params: Promise<{ wallet: string }>;
};

export default async function WalletReportPage({ params }: WalletReportPageProps) {
  const { wallet } = await params;
  if (!isAddress(wallet)) notFound();
  return <ReportView wallet={wallet} />;
}
