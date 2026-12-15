import { z } from "zod";
import type { PublicBaseUrls } from "@/lib/coingecko/client";
import { httpsUrl, positiveIntMax } from "@/lib/config/env-parsers";
import { MAX_HEADLINE_COINGECKO_CALLS } from "@/lib/headline/env";

/** The keys only the fixture recorder reads. The app does not check them at start. */
export const recorderEnvSchema = z.object({
  COINGECKO_PUBLIC_BASE_URL: httpsUrl,
  COINGECKO_PUBLIC_API_BASE_URL: httpsUrl,
  HEADLINE_RECORD_MAX_WINDOWS: positiveIntMax(MAX_HEADLINE_COINGECKO_CALLS),
});

export type RecorderEnv = PublicBaseUrls & {
  /** Candle windows the recorder reads for one token. A token with more headlines is recorded at a higher importance, so the recording stays small. */
  headlineMaxWindows: number;
};

export function parseRecorderEnv(env: Record<string, string | undefined>): RecorderEnv {
  const parsed = recorderEnvSchema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid recorder environment: ${fields}. See .env.example.`);
  }
  const e = parsed.data;
  return {
    publicBaseUrl: e.COINGECKO_PUBLIC_BASE_URL,
    publicApiBaseUrl: e.COINGECKO_PUBLIC_API_BASE_URL,
    headlineMaxWindows: e.HEADLINE_RECORD_MAX_WINDOWS,
  };
}

export function readRecorderEnv(): RecorderEnv {
  return parseRecorderEnv(process.env);
}
