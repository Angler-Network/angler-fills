import { isAddress } from "@solana/kit";
import { redirect } from "next/navigation";
import { ReportEntry } from "@/components/report/report-entry";
import { resolveDemoWallet } from "@/lib/coingecko/manifest";
import { getConfig } from "@/lib/config";
import { Notice } from "@/components/ui/notice";
import { readAddressInput } from "@/lib/report/view/address-input";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

/** Null when there is no manifest or it holds no wallet. A manifest that cannot be read or parsed is a real fault and is not hidden. */
async function readDemoWallet(): Promise<string | null> {
  try {
    return await resolveDemoWallet(getConfig());
  } catch (error) {
    if (isMissingFile(error)) return null;
    throw error;
  }
}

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
      <ReportEntry examples={config.report.exampleWallets} invalidText={typed.kind === "invalid" ? typed.text : null} />
    );
  }

  const demoWallet = await readDemoWallet();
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
