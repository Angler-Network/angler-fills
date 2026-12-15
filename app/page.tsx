import { redirect } from "next/navigation";
import { LandingScreen } from "@/components/landing/landing-screen";
import { getConfig } from "@/lib/config/config";
import { defaultRule } from "@/lib/landing/default-rule";
import { readLanding } from "@/lib/landing/read";
import { pageMetadata } from "@/lib/seo/page-metadata";

// The figures come from the running server's mode and caches, never from the build.
export const dynamic = "force-dynamic";

export const generateMetadata = () => pageMetadata({ page: "landing" });

type LandingPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Links made before the spot screen moved to /swap carry its query: they still open it. */
const SWAP_QUERY_KEYS = ["token", "pool"] as const;

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const params = await searchParams;
  const swapQuery = new URLSearchParams();
  for (const key of SWAP_QUERY_KEYS) {
    const value = params[key];
    if (typeof value === "string") swapQuery.set(key, value);
  }
  if (swapQuery.size > 0) redirect(`/swap?${swapQuery}`);
  const { token: _token, ...tokenRule } = defaultRule(getConfig());
  return <LandingScreen landing={await readLanding()} tokenRule={tokenRule} />;
}
