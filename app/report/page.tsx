import { isAddress } from "@solana/kit";
import { redirect } from "next/navigation";
import { ReportEntry } from "@/components/report/report-entry";
import { readDemoWallet } from "@/lib/coingecko/manifest";
import { getConfig } from "@/lib/config";
import { Notice } from "@/components/ui/notice";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

function DemoWalletProblem({ message }: { message: string }) {
  return (
    <Notice tone="error" boxed>
      {message}
    </Notice>
  );
}

/** Demo mode opens the demo wallet, whose fixtures are the only data there is. Otherwise the connected wallet opens. */
export default async function ReportPage() {
  if (!getConfig().demoMode) return <ReportEntry />;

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
