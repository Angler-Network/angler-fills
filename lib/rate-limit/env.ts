import { z } from "zod";
import { positiveInt, positiveIntMax } from "@/lib/config/env-parsers";
import type { RateLimitSettings } from "./request-limit";

const MAX_WINDOW_SECONDS = 3600;
const MAX_CLIENTS = 100_000;
/** Used when the environment does not set the two report limits below. */
const DEFAULT_REPORT_CACHED = 60;
const DEFAULT_REPORT_BUILDS_GLOBAL = 3;

/** An HTTP header name, or empty for "trust none". A name with a space or a colon would make `Headers.get` throw on every request. */
const optionalHeaderName = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim())
  .pipe(z.string().regex(/^[A-Za-z0-9-]*$/, "an HTTP header name"))
  .transform((value) => (value === "" ? undefined : value));

export const rateLimitEnvShape = {
  RATE_LIMIT_WINDOW_SECONDS: positiveIntMax(MAX_WINDOW_SECONDS),
  RATE_LIMIT_MAX_CLIENTS: positiveIntMax(MAX_CLIENTS),
  RATE_LIMIT_CLIENT_IP_HEADER: optionalHeaderName,
  RATE_LIMIT_REPORT: positiveInt,
  RATE_LIMIT_REPORT_CACHED: positiveInt.default(DEFAULT_REPORT_CACHED),
  RATE_LIMIT_REPORT_BUILDS_GLOBAL: positiveInt.default(DEFAULT_REPORT_BUILDS_GLOBAL),
  RATE_LIMIT_SWAP: positiveInt,
  RATE_LIMIT_BACKTEST: positiveInt,
  RATE_LIMIT_GAUGE: positiveInt,
  RATE_LIMIT_ARM: positiveInt,
  RATE_LIMIT_GUARD: positiveInt,
  RATE_LIMIT_SPOT: positiveInt,
  RATE_LIMIT_PRETRADE: positiveInt,
};

export function rateLimitSettings(e: z.output<z.ZodObject<typeof rateLimitEnvShape>>): RateLimitSettings {
  return {
    windowSeconds: e.RATE_LIMIT_WINDOW_SECONDS,
    maxClients: e.RATE_LIMIT_MAX_CLIENTS,
    clientIpHeader: e.RATE_LIMIT_CLIENT_IP_HEADER,
    reportCachedPerClient: e.RATE_LIMIT_REPORT_CACHED,
    reportBuildsGlobal: e.RATE_LIMIT_REPORT_BUILDS_GLOBAL,
    limits: {
      report: e.RATE_LIMIT_REPORT,
      swap: e.RATE_LIMIT_SWAP,
      backtest: e.RATE_LIMIT_BACKTEST,
      gauge: e.RATE_LIMIT_GAUGE,
      arm: e.RATE_LIMIT_ARM,
      guard: e.RATE_LIMIT_GUARD,
      spot: e.RATE_LIMIT_SPOT,
      pretrade: e.RATE_LIMIT_PRETRADE,
    },
  };
}
