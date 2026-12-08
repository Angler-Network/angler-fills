import { isMintAddress } from "./mint";

export type TokenParam = { kind: "default" } | { kind: "mint"; mint: string } | { kind: "invalid" };

/**
 * The `token` of the spot page's link. Absent or empty: the default token. Twice (`?token=a&token=b`): the first one
 * counts. Anything else that is no mint address is invalid, and the page says so instead of showing another token.
 */
export function readTokenParam(value: string | readonly string[] | undefined): TokenParam {
  const first = typeof value === "string" || value === undefined ? value : value[0];
  if (first === undefined || first === "") return { kind: "default" };
  return isMintAddress(first) ? { kind: "mint", mint: first } : { kind: "invalid" };
}
