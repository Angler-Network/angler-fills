// Fixed public links required by the Coingecko attribution guide. Not configuration: they never change per deployment.
export const COINGECKO_ATTRIBUTION_URL = "https://www.coingecko.com/en/api";

const SOLANA_EXPLORER_TX_BASE_URL = "https://solscan.io/tx";

export function explorerTxUrl(signature: string): string {
  return `${SOLANA_EXPLORER_TX_BASE_URL}/${signature}`;
}

// Where the Angler news API documents itself. Shown with the news the backtest uses.
export const ANGLER_ATTRIBUTION_URL = "https://api.angler.network/docs";
