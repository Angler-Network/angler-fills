import { HeadlineScreen } from "@/components/headline/headline-screen";
import { readRecordedBacktestTokens } from "@/lib/coingecko/recording/manifest";
import { getConfig } from "@/lib/config/config";
import { readReplayLink, readRuleLink } from "@/lib/headline/view/rule/rule-link";
import { pageMetadata } from "@/lib/seo/page-metadata";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

export const generateMetadata = () => pageMetadata({ page: "headline" });

type HeadlinePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HeadlinePage({ searchParams }: HeadlinePageProps) {
  const params = await searchParams;
  const config = getConfig();
  const { defaults } = config.headline;
  const link = readRuleLink(params, {
    token: config.defaultTokenMint,
    side: "buy",
    minImportance: String(defaults.minImportance),
    keyword: "",
    sizeUsd: defaults.sizeUsd,
    holdingMinutes: String(defaults.holdingMinutes),
    maxCostBps: defaults.maxCostBps,
  });
  return (
    <HeadlineScreen
      tokens={await readRecordedBacktestTokens()}
      demoMode={config.demoMode}
      quoteAssets={config.quoteAssetAddresses}
      pollSeconds={config.headline.pollSeconds}
      tableMaxRows={config.headline.tableMaxRows}
      quoteMaxAgeSeconds={config.swap.quoteMaxAgeSeconds}
      initial={link.values}
      invalidLink={link.invalid}
      replayOnLoad={readReplayLink(params, link)}
    />
  );
}
