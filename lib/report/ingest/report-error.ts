import { CoingeckoError } from "@/lib/coingecko/errors";
import { retryAfterHeaders } from "@/lib/coingecko/site-limit";
import type { ReportError } from "./report-schema";
import {
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_NOT_FOUND,
  HTTP_SERVICE_UNAVAILABLE,
  HTTP_TOO_MANY_REQUESTS,
} from "@/lib/http-status";

export type ReportFailure = { status: number; body: ReportError; headers?: Record<string, string> };

export const INVALID_WALLET: ReportFailure = {
  status: HTTP_BAD_REQUEST,
  body: { error: "invalid_wallet", message: "The wallet is not a base58 Solana address." },
};

/** Fixed texts: an upstream error can name a path with the wallet or an RPC url with a provider key. */
export function toReportFailure(error: unknown): ReportFailure {
  if (error instanceof CoingeckoError) {
    if (error.kind === "fixture") {
      return {
        status: HTTP_NOT_FOUND,
        body: { error: "no_demo_data", message: "Demo mode has no recorded data for this wallet." },
      };
    }
    if (error.kind === "rate_limit") {
      return {
        status: HTTP_TOO_MANY_REQUESTS,
        body: { error: "rate_limited", message: "Coingecko is rate limiting this app. Try again in a minute." },
        headers: retryAfterHeaders(error),
      };
    }
    if (error.kind !== "config" && error.kind !== "input") {
      return {
        status: HTTP_SERVICE_UNAVAILABLE,
        body: {
          error: "upstream_failed",
          message: "Coingecko did not answer with usable data. Try again in a moment.",
        },
      };
    }
  }
  return {
    status: HTTP_INTERNAL_SERVER_ERROR,
    body: { error: "report_failed", message: "The report could not be built." },
  };
}
