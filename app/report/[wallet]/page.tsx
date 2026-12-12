import { isAddress } from "@solana/kit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/report/report-view";
import { readExampleResults } from "@/lib/coingecko/manifest";
import { getConfig } from "@/lib/config";
import { exampleCards, newsExample } from "@/lib/report/view/example-cards";
import { pageMetadata } from "@/lib/seo/page-metadata";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

type WalletReportPageProps = {
  params: Promise<{ wallet: string }>;
};

export async function generateMetadata({ params }: WalletReportPageProps): Promise<Metadata> {
  const { wallet } = await params;
  return isAddress(wallet) ? pageMetadata({ page: "report", wallet }) : { title: "Not a Solana address" };
}

export default async function WalletReportPage({ params }: WalletReportPageProps) {
  const { wallet } = await params;
  if (!isAddress(wallet)) notFound();
  const { demoMode, report } = getConfig();
  // Demo mode has data for its one wallet: an example with news would lead to a report that cannot be built.
  const example = demoMode
    ? null
    : newsExample(exampleCards(report.exampleWallets, await readExampleResults()), wallet);
  return <ReportView wallet={wallet} demoMode={demoMode} newsExample={example} />;
}
