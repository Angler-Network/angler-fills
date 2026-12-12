import { HeadlineScreen } from "@/components/headline/headline-screen";
import { readRecordedBacktestTokens } from "@/lib/coingecko/manifest";
import { getConfig } from "@/lib/config";
import { isMintAddress } from "@/lib/solana/mint";
import { pageMetadata } from "@/lib/seo/page-metadata";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

export const generateMetadata = () => pageMetadata({ page: "headline" });

type HeadlinePageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function HeadlinePage({ searchParams }: HeadlinePageProps) {
  const params = await searchParams;
  const config = getConfig();
  const requested = typeof params.token === "string" && isMintAddress(params.token) ? params.token : undefined;
  const { defaults } = config.headline;
  return (
    <HeadlineScreen
      tokens={await readRecordedBacktestTokens()}
      demoMode={config.demoMode}
      quoteAssets={config.quoteAssetAddresses}
      pollSeconds={config.headline.pollSeconds}
      quoteMaxAgeSeconds={config.swap.quoteMaxAgeSeconds}
      initial={{
        token: requested ?? config.defaultTokenMint,
        side: "buy",
        minImportance: String(defaults.minImportance),
        keyword: "",
        sizeUsd: defaults.sizeUsd,
        holdingMinutes: String(defaults.holdingMinutes),
        maxCostBps: defaults.maxCostBps,
      }}
    />
  );
}
