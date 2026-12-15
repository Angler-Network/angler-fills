import { BadTokenScreen } from "@/components/spot/bad-token-screen";
import { SpotScreen } from "@/components/spot/spot-screen";
import { readDemoWallet, readRecordedTokens } from "@/lib/coingecko/recording/manifest";
import { getConfig } from "@/lib/config/config";
import { resolveBuyToken } from "@/lib/solana/buy-token";
import { isMintAddress } from "@/lib/solana/mint";
import { readTokenParam } from "@/lib/solana/token-param";
import { getSellTokens } from "@/lib/solana/tokens";
import { pageMetadata } from "@/lib/seo/page-metadata";

type SpotPageProps = {
  searchParams: Promise<{ token?: string | string[]; pool?: string | string[] }>;
};

const BUY_TOKEN_ERRORS = {
  "not-a-mint": "This address is not a token mint, so there is nothing to swap.",
  unavailable: "The token could not be read from Solana right now. Reload to try again.",
} as const;

/** The head names the token of the link, or the default token when the link has none. A link with a bad token names none. */
export async function generateMetadata({ searchParams }: SpotPageProps) {
  const tokenParam = readTokenParam((await searchParams).token);
  const token =
    tokenParam.kind === "mint" ? tokenParam.mint : tokenParam.kind === "default" ? getConfig().defaultTokenMint : null;
  return pageMetadata({ page: "swap", token });
}

function addressParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" && isMintAddress(value) ? value : undefined;
}

export default async function SpotPage({ searchParams }: SpotPageProps) {
  // Read the query first: it makes the page dynamic, so the Solana RPC is never called at build time.
  const params = await searchParams;
  const tokenParam = readTokenParam(params.token);
  const config = getConfig();
  const badToken = (message: string) => (
    <BadTokenScreen message={message} demoMode={config.demoMode} quoteAssets={config.quoteAssetAddresses} />
  );
  if (tokenParam.kind === "invalid") return badToken(BUY_TOKEN_ERRORS["not-a-mint"]);
  const requested = tokenParam.kind === "mint" ? tokenParam.mint : config.defaultTokenMint;
  const sellTokens = getSellTokens(config.solMint);
  const buyToken = await resolveBuyToken(requested, sellTokens);

  if (buyToken.status !== "ready") return badToken(BUY_TOKEN_ERRORS[buyToken.status]);
  const { demoMode } = config;
  return (
    <SpotScreen
      key={buyToken.token.mint}
      token={buyToken.token}
      initialPoolAddress={addressParam(params.pool)}
      sellTokens={sellTokens}
      demoMode={demoMode}
      recordedTokens={demoMode ? await readRecordedTokens() : []}
      reportScope={demoMode ? { demo: true, wallet: await readDemoWallet(config) } : { demo: false }}
      quoteMaxAgeSeconds={config.swap.quoteMaxAgeSeconds}
      costLevels={config.swap.costLevels}
      quoteReferenceUsd={config.quoteReferenceUsd}
      solReserve={{ mint: config.solMint, lamports: config.swap.solReserveLamports }}
      quoteAssets={config.quoteAssetAddresses}
    />
  );
}
