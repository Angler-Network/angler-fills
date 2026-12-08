import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import { SwapCard } from "@/components/swap/swap-card";
import { getConfig } from "@/lib/config";
import { resolveBuyToken } from "@/lib/solana/buy-token";
import { isMintAddress } from "@/lib/solana/mint";
import { getSellTokens } from "@/lib/solana/tokens";

type SpotPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

const BUY_TOKEN_ERRORS = {
  "not-a-mint": "This address is not a token mint, so there is nothing to swap.",
  unavailable: "The token could not be read from Solana right now. Reload to try again.",
} as const;

export default async function SpotPage({ searchParams }: SpotPageProps) {
  // Read the query first: it makes the page dynamic, so the Solana RPC is never called at build time.
  const { token } = await searchParams;
  const config = getConfig();
  const requested = typeof token === "string" && isMintAddress(token) ? token : config.defaultTokenMint;
  const sellTokens = getSellTokens(config.solMint);
  const buyToken = await resolveBuyToken(requested, sellTokens);

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-card bg-app-card p-4">
        <h1 className="text-title">Spot</h1>
        <p className="text-body text-app-muted">The spot screen lands here.</p>
        <CoingeckoAttribution subject="Market data" />
      </section>
      {buyToken.status === "ready" ? (
        <SwapCard
          buyToken={buyToken.token}
          sellTokens={sellTokens}
          demoMode={config.demoMode}
          quoteMaxAgeSeconds={config.swapQuoteMaxAgeSeconds}
        />
      ) : (
        <p role="alert" className="text-body text-app-down">
          {BUY_TOKEN_ERRORS[buyToken.status]}
        </p>
      )}
    </div>
  );
}
