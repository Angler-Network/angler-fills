import type { ScaledUi } from "./scaled-ui/scaled-ui";

export const SOLANA_CHAIN = "solana:mainnet";

export type SwapToken = {
  mint: string;
  symbol: string;
  decimals: number;
  /** Set for a Token-2022 mint whose wallets show the raw amount times a multiplier (tokenized stocks). */
  scaledUi?: ScaledUi;
};

// Protocol constants: USDC's mint and the decimals of SOL and USDC are fixed on Solana mainnet.
/** The token an armed Headline Order pays with: the rule's size is in USD, and USDC is the dollar token the swap card also sells. */
export const USDC: SwapToken = { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", decimals: 6 };
export const SOL_DECIMALS = 9;

/**
 * The tokens a user can sell in the swap card. SOL is swapped as wrapped SOL, which Jupiter wraps and unwraps itself.
 * The SOL mint is configuration, so the server passes it in and hands the list to the client.
 */
export function getSellTokens(solMint: string): readonly SwapToken[] {
  return [{ mint: solMint, symbol: "SOL", decimals: SOL_DECIMALS }, USDC];
}

const SHORT_ADDRESS_EDGE = 4;

export function shortAddress(address: string): string {
  return `${address.slice(0, SHORT_ADDRESS_EDGE)}…${address.slice(-SHORT_ADDRESS_EDGE)}`;
}
