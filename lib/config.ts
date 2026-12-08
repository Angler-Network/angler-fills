import "server-only";
import { z } from "zod";

const booleanFromEnv = z
  .enum(["true", "false", ""])
  .optional()
  .transform((value) => value === "true");

const optionalSecret = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== "" ? value.trim() : undefined));

const httpsUrl = z.url({ protocol: /^https$/ });

export const envSchema = z.object({
  COINGECKO_API_KEY: optionalSecret,
  COINGECKO_PRO_BASE_URL: httpsUrl,
  COINGECKO_NETWORK: z.string().min(1),
  COINGECKO_CACHE_SECONDS: z.coerce.number().int().nonnegative(),
  DEMO_MODE: booleanFromEnv,
  DEMO_WALLET_ADDRESS: z.string().min(32).max(44),
  SOLANA_RPC_URL: httpsUrl,
  SOL_MINT: z.string().min(32).max(44),
  JUPITER_API_BASE_URL: httpsUrl,
  THIN_LIQUIDITY_TRADE_SHARE: z.string().regex(/^(0?\.\d*[1-9]\d*|1(\.0+)?)$/, "a decimal share above 0 and at most 1"),
  MARKET_PRICE_MAX_GAP_MINUTES: z.coerce.number().int().positive(),
});

export type AppConfig = {
  coingecko: {
    apiKey: string | undefined;
    proBaseUrl: string;
    network: string;
    cacheSeconds: number;
  };
  demoMode: boolean;
  demoWalletAddress: string;
  solanaRpcUrl: string;
  solMint: string;
  jupiterApiBaseUrl: string;
  /** Decimal string, so the report compares it with decimal.js and not with a float. */
  thinLiquidityTradeShare: string;
  marketPriceMaxGapMinutes: number;
};

export function parseConfig(env: Record<string, string | undefined>): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid environment: ${fields}. See .env.example.`);
  }
  const e = parsed.data;
  return {
    coingecko: {
      apiKey: e.COINGECKO_API_KEY,
      proBaseUrl: e.COINGECKO_PRO_BASE_URL,
      network: e.COINGECKO_NETWORK,
      cacheSeconds: e.COINGECKO_CACHE_SECONDS,
    },
    demoMode: e.DEMO_MODE || e.COINGECKO_API_KEY === undefined,
    demoWalletAddress: e.DEMO_WALLET_ADDRESS,
    solanaRpcUrl: e.SOLANA_RPC_URL,
    solMint: e.SOL_MINT,
    jupiterApiBaseUrl: e.JUPITER_API_BASE_URL,
    thinLiquidityTradeShare: e.THIN_LIQUIDITY_TRADE_SHARE,
    marketPriceMaxGapMinutes: e.MARKET_PRICE_MAX_GAP_MINUTES,
  };
}

let cached: AppConfig | undefined;

export function getConfig(): AppConfig {
  cached ??= parseConfig(process.env);
  return cached;
}
