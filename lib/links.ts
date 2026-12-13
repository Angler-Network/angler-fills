// Fixed public links required by the Coingecko attribution guide. Not configuration: they never change per deployment.
// Angler's is where its news API documents itself. Shown with the news the backtest uses.
export const PROVIDERS = {
  coingecko: { name: "CoinGecko", chipLabel: "CoinGecko", url: "https://www.coingecko.com/en/api" },
  angler: { name: "Angler", chipLabel: "News by Angler", url: "https://api.angler.network/docs" },
} as const;

/** The source of this app, linked from the documents an agent reads. */
export const REPOSITORY_URL = "https://github.com/Angler-Network/angler-fills";
/** The repository as GitHub's API names it: its star count is read from `${GITHUB_API_BASE_URL}/repos/${REPOSITORY_SLUG}`. */
export const REPOSITORY_SLUG = "Angler-Network/angler-fills";
export const GITHUB_API_BASE_URL = "https://api.github.com";

/** The Angler family: the company site, its news app and the sister projects, linked from the footer. */
export const ANGLER_LINKS = {
  site: "https://www.angler.network",
  news: "https://news.angler.network",
  movers: "https://movers.angler.network",
  fills: "https://fills.angler.network",
  pocket: "https://pocket.angler.network",
} as const;

/** Where a visitor with no Solana wallet installs one. Fixed public pages, not configuration. */
export const WALLET_DOWNLOADS = [
  { name: "Phantom", url: "https://phantom.com/download" },
  { name: "Solflare", url: "https://solflare.com/download" },
  { name: "Backpack", url: "https://backpack.app/downloads" },
] as const;

const SOLANA_EXPLORER_TX_BASE_URL = "https://solscan.io/tx";

const POOL_PAGE_BASE_URL = "https://www.geckoterminal.com";

/** The pool's page at GeckoTerminal (Coingecko): its candles, liquidity and trades, the data the swap was priced from. `network` is the Coingecko network id. */
export function poolPageUrl(network: string, address: string): string {
  return `${POOL_PAGE_BASE_URL}/${network}/pools/${address}`;
}

export function explorerTxUrl(signature: string): string {
  return `${SOLANA_EXPLORER_TX_BASE_URL}/${signature}`;
}
