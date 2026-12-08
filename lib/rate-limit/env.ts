import { z } from "zod";
import type { RateLimitSettings } from "./request-limit";

const MAX_WINDOW_SECONDS = 3600;
const MAX_CLIENTS = 100_000;

const limit = z.coerce.number().int().positive();

/** An HTTP header name, or empty for "trust none". A name with a space or a colon would make `Headers.get` throw on every request. */
const optionalHeaderName = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim())
  .pipe(z.string().regex(/^[A-Za-z0-9-]*$/, "an HTTP header name"))
  .transform((value) => (value === "" ? undefined : value));

export const rateLimitEnvShape = {
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().max(MAX_WINDOW_SECONDS),
  RATE_LIMIT_MAX_CLIENTS: z.coerce.number().int().positive().max(MAX_CLIENTS),
  RATE_LIMIT_CLIENT_IP_HEADER: optionalHeaderName,
  RATE_LIMIT_REPORT: limit,
  RATE_LIMIT_SWAP: limit,
  RATE_LIMIT_BACKTEST: limit,
  RATE_LIMIT_GAUGE: limit,
  RATE_LIMIT_ARM: limit,
  RATE_LIMIT_GUARD: limit,
  RATE_LIMIT_SPOT: limit,
  RATE_LIMIT_PRETRADE: limit,
};

export function rateLimitSettings(e: z.output<z.ZodObject<typeof rateLimitEnvShape>>): RateLimitSettings {
  return {
    windowSeconds: e.RATE_LIMIT_WINDOW_SECONDS,
    maxClients: e.RATE_LIMIT_MAX_CLIENTS,
    clientIpHeader: e.RATE_LIMIT_CLIENT_IP_HEADER,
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
