import { SpotScreen } from "@/components/spot/spot-screen";
import { getConfig } from "@/lib/config";
import { resolveBuyToken } from "@/lib/solana/buy-token";
import { isMintAddress } from "@/lib/solana/mint";
import { getSellTokens } from "@/lib/solana/tokens";

type SpotPageProps = {
  searchParams: Promise<{ token?: string | string[]; pool?: string | string[] }>;
};

const BUY_TOKEN_ERRORS = {
  "not-a-mint": "This address is not a token mint, so there is nothing to swap.",
  unavailable: "The token could not be read from Solana right now. Reload to try again.",
} as const;

function addressParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" && isMintAddress(value) ? value : undefined;
}

export default async function SpotPage({ searchParams }: SpotPageProps) {
  // Read the query first: it makes the page dynamic, so the Solana RPC is never called at build time.
  const params = await searchParams;
  const config = getConfig();
  const requested = addressParam(params.token) ?? config.defaultTokenMint;
  const sellTokens = getSellTokens(config.solMint);
  const buyToken = await resolveBuyToken(requested, sellTokens);

  if (buyToken.status !== "ready") {
    return (
      <p role="alert" className="text-body text-app-down">
        {BUY_TOKEN_ERRORS[buyToken.status]}
      </p>
    );
  }
  return (
    <SpotScreen
      key={buyToken.token.mint}
      token={buyToken.token}
      initialPoolAddress={addressParam(params.pool)}
      sellTokens={sellTokens}
      demoMode={config.demoMode}
      quoteMaxAgeSeconds={config.swap.quoteMaxAgeSeconds}
      quoteAssets={config.quoteAssetAddresses}
    />
  );
}
