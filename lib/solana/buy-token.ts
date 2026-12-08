import "server-only";
import { getMintInfo, NotAMintError } from "./mint";
import { shortAddress, type SwapToken } from "./tokens";

export type BuyTokenResult =
  { status: "ready"; token: SwapToken } | { status: "not-a-mint" } | { status: "unavailable" };

/** Symbol and name come from the search worker later; until then a token that is not a sell token is shown by its short mint. */
export async function resolveBuyToken(mint: string, sellTokens: readonly SwapToken[]): Promise<BuyTokenResult> {
  const known = sellTokens.find((token) => token.mint === mint);
  if (known) return { status: "ready", token: known };
  try {
    const { decimals, scaledUi } = await getMintInfo(mint);
    return {
      status: "ready",
      token: { mint, symbol: shortAddress(mint), decimals, ...(scaledUi ? { scaledUi } : {}) },
    };
  } catch (error) {
    return error instanceof NotAMintError ? { status: "not-a-mint" } : { status: "unavailable" };
  }
}
