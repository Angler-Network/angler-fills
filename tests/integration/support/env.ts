import { vi } from "vitest";
import { readEnvExample } from "@/tests/support/env-example";

export const FAKE_COINGECKO_KEY = "coingecko-fake-key-coingecko-fake-key";
export const FAKE_ANGLER_KEY = "angler-fake-key-angler-fake-key";
export const FAKE_JUPITER_KEY = "jupiter-fake-key-jupiter-fake-key";

export const EXAMPLE = readEnvExample();

/** The hosts the app calls. They come from `.env.example`, the values a reader copies. */
export const COINGECKO_BASE_PATH = new URL(EXAMPLE["COINGECKO_PRO_BASE_URL"] ?? "").pathname;

export const HOSTS = {
  coingecko: new URL(EXAMPLE["COINGECKO_PRO_BASE_URL"] ?? "").hostname,
  angler: new URL(EXAMPLE["ANGLER_API_BASE_URL"] ?? "").hostname,
  jupiter: new URL(EXAMPLE["JUPITER_API_BASE_URL"] ?? "").hostname,
  solanaRpc: new URL(EXAMPLE["SOLANA_RPC_URL"] ?? "").hostname,
};

function apply(values: Record<string, string>): void {
  for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
}

/** The environment of a reader who copied `.env.example` and set no key: demo mode on the committed fixtures. */
export function useDemoEnv(overrides: Record<string, string> = {}): void {
  apply({ ...EXAMPLE, ...overrides });
}

/** Keys are set, so every read goes through `fetch`. The keys are fake and the fake upstream checks them. */
export function useLiveEnv(overrides: Record<string, string> = {}): void {
  apply({
    ...EXAMPLE,
    COINGECKO_API_KEY: FAKE_COINGECKO_KEY,
    ANGLER_API_KEY: FAKE_ANGLER_KEY,
    JUPITER_API_KEY: FAKE_JUPITER_KEY,
    ...overrides,
  });
}
