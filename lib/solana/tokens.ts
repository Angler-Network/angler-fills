// Protocol constants: these mints and decimals are fixed on Solana mainnet, so they are not configuration.

export const SOLANA_CHAIN = "solana:mainnet";

export type SwapToken = {
  mint: string;
  symbol: string;
  decimals: number;
};

/** The tokens a user can sell in the swap card. SOL is swapped as wrapped SOL, which Jupiter wraps and unwraps itself. */
export const SELL_TOKENS: readonly SwapToken[] = [
  { mint: "So11111111111111111111111111111111111111112", symbol: "SOL", decimals: 9 },
  { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", decimals: 6 },
];

const SHORT_ADDRESS_EDGE = 4;

export function shortAddress(address: string): string {
  return `${address.slice(0, SHORT_ADDRESS_EDGE)}…${address.slice(-SHORT_ADDRESS_EDGE)}`;
}
