import "server-only";
import { address, createSolanaRpc, isAddress } from "@solana/kit";
import { z } from "zod";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { type ScaledUi, scaledUiConfigSchema } from "./scaled-ui/scaled-ui";

const SCALED_UI_EXTENSION = "scaledUiAmountConfig";

const parsedMintSchema = z.object({
  program: z.string(),
  parsed: z.object({
    type: z.literal("mint"),
    info: z.object({
      decimals: z.number().int().min(0).max(30),
      extensions: z.array(z.object({ extension: z.string(), state: z.unknown() })).optional(),
    }),
  }),
});

export class NotAMintError extends Error {
  constructor() {
    super("This address is not a token mint.");
  }
}

export type MintInfo = {
  decimals: number;
  /** The Token-2022 scaled UI amount extension, read now, or null for a mint without it. */
  scaledUi: ScaledUi | null;
};

export function isMintAddress(value: string): boolean {
  return isAddress(value);
}

/**
 * Reads a mint from the Solana RPC: its decimals and its scaled UI amount extension, which makes wallets show the raw
 * amount times a multiplier. Throws NotAMintError for another account; any other error is the RPC failing or timing out,
 * or an extension this app cannot read (a token it would show in the wrong unit is not shown).
 */
export async function getMintInfo(
  mint: string,
  config: Pick<AppConfig, "solanaRpcUrl" | "upstreamTimeoutMs"> = getConfig(),
): Promise<MintInfo> {
  const rpc = createSolanaRpc(config.solanaRpcUrl);
  const { value } = await rpc
    .getAccountInfo(address(mint), { encoding: "jsonParsed" })
    .send({ abortSignal: AbortSignal.timeout(config.upstreamTimeoutMs) });
  const parsed = parsedMintSchema.safeParse(value?.data);
  if (!parsed.success) throw new NotAMintError();
  const { decimals, extensions = [] } = parsed.data.parsed.info;
  const extension = extensions.find((entry) => entry.extension === SCALED_UI_EXTENSION);
  if (!extension) return { decimals, scaledUi: null };
  return { decimals, scaledUi: { ...scaledUiConfigSchema.parse(extension.state), readAt: new Date().toISOString() } };
}
