import { CoingeckoError } from "@/lib/coingecko/errors";
import type { ReportError } from "./report-schema";

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const HTTP_BAD_GATEWAY = 502;

export type ReportFailure = { status: number; body: ReportError };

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
      };
    }
    if (error.kind !== "config" && error.kind !== "input") {
      return {
        status: HTTP_BAD_GATEWAY,
        body: { error: "upstream_failed", message: "Coingecko did not answer with usable data." },
      };
    }
  }
  return {
    status: HTTP_INTERNAL_SERVER_ERROR,
    body: { error: "report_failed", message: "The report could not be built." },
  };
}
