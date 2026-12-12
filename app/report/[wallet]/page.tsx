import { isAddress } from "@solana/kit";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/report/report-view";
import { readExampleResults } from "@/lib/coingecko/manifest";
import { getConfig } from "@/lib/config";
import { exampleCards, newsExample } from "@/lib/report/view/example-cards";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

type WalletReportPageProps = {
  params: Promise<{ wallet: string }>;
};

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
