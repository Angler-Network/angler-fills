import { isAddress } from "@solana/kit";
import { redirect } from "next/navigation";
import { ReportEntry } from "@/components/report/page/report-entry";
import { readDemoWallet } from "@/lib/coingecko/recording/manifest";
import { getConfig } from "@/lib/config/config";
import { txSampleOf } from "@/lib/report/env";
import { Notice } from "@/components/ui/notice";
import { readExampleCards } from "@/lib/report/ingest/read-example-cards";
import { readAddressInput } from "@/lib/report/view/address-input";
import { pageMetadata } from "@/lib/seo/page-metadata";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

export const generateMetadata = () => pageMetadata({ page: "report-entry" });

function DemoWalletProblem({ message }: { message: string }) {
  return (
    <Notice tone="error" boxed>
      {message}
    </Notice>
  );
}

type ReportPageProps = {
  searchParams: Promise<{ address?: string | string[] }>;
};

/**
 * Demo mode opens the demo wallet, whose fixtures are the only data there is. Otherwise the page asks for an address
 * (a pasted one opens its report) or a connected wallet, and offers the example wallets of the settings.
 */
export default async function ReportPage({ searchParams }: ReportPageProps) {
  const config = getConfig();
  if (!config.demoMode) {
    const typed = readAddressInput((await searchParams).address);
    if (typed.kind === "address") redirect(`/report/${typed.address}`);
    return (
      <ReportEntry
        examples={await readExampleCards(config.report.exampleWallets)}
        invalidText={typed.kind === "invalid" ? typed.text : null}
        txSample={txSampleOf(config.report, config.demoMode)}
      />
    );
  }

  const demoWallet = await readDemoWallet(getConfig());
  if (demoWallet === null) {
    return (
      <DemoWalletProblem message="Demo mode has no recorded wallet. Run pnpm fixtures:record with a Coingecko key, or set DEMO_WALLET_ADDRESS." />
    );
  }
  if (!isAddress(demoWallet)) {
    return (
      <DemoWalletProblem message="The demo wallet is not a Solana address. Check DEMO_WALLET_ADDRESS or the fixtures manifest." />
    );
  }
  redirect(`/report/${demoWallet}`);
}
