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

function BadToken({ text }: { text: string }) {
  return (
    <p role="alert" className="text-body text-app-down">
      {text}
    </p>
  );
}

function addressParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" && isMintAddress(value) ? value : undefined;
}

/** A `token` in the link that is not a mint address. The page says so instead of showing the default token as if it was asked for. */
function badTokenParam(value: string | string[] | undefined): boolean {
  return value !== undefined && addressParam(value) === undefined;
}

export default async function SpotPage({ searchParams }: SpotPageProps) {
  // Read the query first: it makes the page dynamic, so the Solana RPC is never called at build time.
  const params = await searchParams;
  if (badTokenParam(params.token)) return <BadToken text={BUY_TOKEN_ERRORS["not-a-mint"]} />;
  const config = getConfig();
  const requested = addressParam(params.token) ?? config.defaultTokenMint;
  const sellTokens = getSellTokens(config.solMint);
  const buyToken = await resolveBuyToken(requested, sellTokens);

  if (buyToken.status !== "ready") return <BadToken text={BUY_TOKEN_ERRORS[buyToken.status]} />;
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
