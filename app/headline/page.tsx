import { HeadlineScreen } from "@/components/headline/headline-screen";
import type { TokenOption } from "@/components/headline/token-picker";
import { readManifest } from "@/lib/coingecko/manifest";
import { getConfig } from "@/lib/config";
import { isMintAddress } from "@/lib/solana/mint";

// The mode comes from the environment of the running server, never from the build.
export const dynamic = "force-dynamic";

type HeadlinePageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

/** The tokens the recorder picked, which are the ones the demo has data for. None when there is no recording. */
async function recordedTokens(): Promise<TokenOption[]> {
  try {
    return (await readManifest()).tokens.map(({ address, symbol }) => ({ address, symbol }));
  } catch {
    return [];
  }
}

export default async function HeadlinePage({ searchParams }: HeadlinePageProps) {
  const params = await searchParams;
  const config = getConfig();
  const requested = typeof params.token === "string" && isMintAddress(params.token) ? params.token : undefined;
  const { defaults } = config.headline;
  return (
    <HeadlineScreen
      tokens={await recordedTokens()}
      demoMode={config.demoMode}
      quoteAssets={config.quoteAssetAddresses}
      pollSeconds={config.headline.pollSeconds}
      quoteMaxAgeSeconds={config.swap.quoteMaxAgeSeconds}
      initial={{
        token: requested ?? config.defaultTokenMint,
        minImportance: String(defaults.minImportance),
        sizeUsd: defaults.sizeUsd,
        holdingMinutes: String(defaults.holdingMinutes),
        maxCostBps: defaults.maxCostBps,
      }}
    />
  );
}
