import { redirect } from "next/navigation";
import { ReportEntry } from "@/components/report/report-entry";
import { resolveDemoWallet } from "@/lib/coingecko/manifest";
import { getConfig } from "@/lib/config";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

async function readDemoWallet(): Promise<string | null> {
  try {
    return await resolveDemoWallet(getConfig());
  } catch {
    return null;
  }
}

/** Demo mode opens the demo wallet, whose fixtures are the only data there is. Otherwise the connected wallet opens. */
export default async function ReportPage() {
  if (!getConfig().demoMode) return <ReportEntry />;

  const demoWallet = await readDemoWallet();
  if (demoWallet !== null) redirect(`/report/${demoWallet}`);
  return (
    <p role="alert" className="rounded-card bg-app-card p-4 text-body text-app-down">
      Demo mode has no recorded wallet. Run pnpm fixtures:record with a Coingecko key, or set DEMO_WALLET_ADDRESS.
    </p>
  );
}
