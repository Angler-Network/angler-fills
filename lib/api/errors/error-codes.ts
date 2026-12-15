import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_NOT_FOUND,
  HTTP_SERVICE_UNAVAILABLE,
  HTTP_TOO_MANY_REQUESTS,
  HTTP_UNPROCESSABLE_ENTITY,
} from "@/lib/shared/http-status";

type ErrorCodeSpec = { status: number; meaning: string };

/**
 * Every code an /api route answers in `error`, with the one HTTP status it comes with. `meaning` is the text of the
 * OpenAPI document and of `llms.txt`, so a code is explained once. Upstream failures are 503, never 502 or 504:
 * see `http-status.ts`.
 */
export const API_ERRORS = {
  invalid_query: {
    status: HTTP_BAD_REQUEST,
    meaning: "A query parameter is missing or malformed. `fields` names each one.",
  },
  invalid_body: { status: HTTP_BAD_REQUEST, meaning: "The JSON body of a POST is missing or malformed." },
  invalid_wallet: { status: HTTP_BAD_REQUEST, meaning: "The wallet is not a base58 Solana address." },
  invalid_signature: {
    status: HTTP_BAD_REQUEST,
    meaning: "The signature is not a base58 Solana transaction signature.",
  },
  invalid_transaction: { status: HTTP_BAD_REQUEST, meaning: "The signed transaction cannot be read or is not a swap." },
  swap_rejected: {
    status: HTTP_BAD_REQUEST,
    meaning: "The swap service rejected the request. The message says why, for example that no route exists.",
  },
  not_found: { status: HTTP_NOT_FOUND, meaning: "No /api route has this path." },
  no_transaction: { status: HTTP_NOT_FOUND, meaning: "The Solana RPC has no transaction with this signature." },
  no_pool: { status: HTTP_NOT_FOUND, meaning: "CoinGecko has no pool for the token." },
  no_liquidity: { status: HTTP_NOT_FOUND, meaning: "The token's pool has no liquidity figure to price a trade on." },
  no_coin: {
    status: HTTP_NOT_FOUND,
    meaning: "CoinGecko links the token to no listed coin, so no news can be matched to it.",
  },
  no_news: { status: HTTP_NOT_FOUND, meaning: "There is no news to run the rule on." },
  no_candles: { status: HTTP_NOT_FOUND, meaning: "CoinGecko has no candles for the pool." },
  no_price: { status: HTTP_NOT_FOUND, meaning: "CoinGecko has no price for the token." },
  no_demo_data: {
    status: HTTP_NOT_FOUND,
    meaning: "Demo mode has no recording of this request. Live mode reads the providers.",
  },
  wrong_mode: {
    status: HTTP_CONFLICT,
    meaning: "The route does not exist in this mode: polling is live only, replay is demo only.",
  },
  swap_refused: {
    status: HTTP_UNPROCESSABLE_ENTITY,
    meaning: "The swap would fail when simulated, or cannot be checked. Nothing was signed.",
  },
  swap_failed: {
    status: HTTP_UNPROCESSABLE_ENTITY,
    meaning: "The swap was sent and failed or expired on the network. `signature` is the transaction to look up.",
  },
  rate_limited: {
    status: HTTP_TOO_MANY_REQUESTS,
    meaning: "Over the app's limit, or a provider is rate limiting it. `retry-after` is the seconds to wait.",
  },
  internal_error: {
    status: HTTP_INTERNAL_SERVER_ERROR,
    meaning: "A failure of this app, not of a provider. Trying again will not help.",
  },
  upstream_failed: {
    status: HTTP_SERVICE_UNAVAILABLE,
    meaning: "A data provider did not answer with usable data. Try again in a moment.",
  },
  busy: {
    status: HTTP_SERVICE_UNAVAILABLE,
    meaning: "The server chose not to read the providers now. `retry-after` is the seconds to wait.",
  },
  balance_unavailable: {
    status: HTTP_SERVICE_UNAVAILABLE,
    meaning: "The wallet balance cannot be read (demo mode, or the Solana RPC failed).",
  },
  swap_unconfirmed: {
    status: HTTP_SERVICE_UNAVAILABLE,
    meaning:
      "The swap may have been sent but is not confirmed. `signature` is the transaction to check before trying again.",
  },
} as const satisfies Record<string, ErrorCodeSpec>;

export type ApiErrorCode = keyof typeof API_ERRORS;

export const API_ERROR_CODES = Object.keys(API_ERRORS) as [ApiErrorCode, ...ApiErrorCode[]];
