import { CoingeckoAttribution } from "@/components/attribution/coingecko-attribution";
import { SwapCard } from "@/components/swap/swap-card";
import { getConfig } from "@/lib/config";
import { getMintDecimals, isMintAddress } from "@/lib/solana/mint";
import { SELL_TOKENS, shortAddress, type SwapToken } from "@/lib/solana/tokens";

type SpotPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

/** Symbol and name come from the search worker later; until then a token that is not SOL or USDC is shown by its short mint. */
async function resolveBuyToken(mint: string): Promise<SwapToken | null> {
  const known = SELL_TOKENS.find((token) => token.mint === mint);
  if (known) return known;
  try {
    return { mint, symbol: shortAddress(mint), decimals: await getMintDecimals(mint) };
  } catch {
    return null;
  }
}

export default async function SpotPage({ searchParams }: SpotPageProps) {
  // Read the query first: it makes the page dynamic, so the Solana RPC is never called at build time.
  const { token } = await searchParams;
  const config = getConfig();
  const requested = typeof token === "string" && isMintAddress(token) ? token : config.defaultTokenMint;
  const buyToken = await resolveBuyToken(requested);

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-card bg-app-card p-4">
        <h1 className="text-title">Spot</h1>
        <p className="text-body text-app-muted">The spot screen lands here.</p>
        <CoingeckoAttribution subject="Market data" />
      </section>
      {buyToken ? (
        <SwapCard buyToken={buyToken} demoMode={config.demoMode} />
      ) : (
        <p className="text-body text-app-down">This address is not a token mint, so there is nothing to swap.</p>
      )}
    </div>
  );
}
