import "server-only";
import { address, createSolanaRpc, isAddress } from "@solana/kit";
import { z } from "zod";
import { getConfig } from "@/lib/config";

const parsedMintSchema = z.object({
  program: z.string(),
  parsed: z.object({
    type: z.literal("mint"),
    info: z.object({ decimals: z.number().int().min(0).max(30) }),
  }),
});

// Decimals of a mint never change, so one read per mint per server process is enough.
const decimalsByMint = new Map<string, number>();

export function isMintAddress(value: string): boolean {
  return isAddress(value);
}

/** Reads the decimals of an SPL mint from the Solana RPC. Throws when the address is not a mint. */
export async function getMintDecimals(mint: string): Promise<number> {
  const known = decimalsByMint.get(mint);
  if (known !== undefined) return known;
  const rpc = createSolanaRpc(getConfig().solanaRpcUrl);
  const { value } = await rpc.getAccountInfo(address(mint), { encoding: "jsonParsed" }).send();
  const parsed = parsedMintSchema.safeParse(value?.data);
  if (!parsed.success) throw new Error("This address is not a token mint.");
  decimalsByMint.set(mint, parsed.data.parsed.info.decimals);
  return parsed.data.parsed.info.decimals;
}
