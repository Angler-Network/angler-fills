import { createHash } from "node:crypto";

export type QueryValue = string | number | boolean | undefined;

export type CoingeckoRequest = {
  /** Path below the pro base URL, starting with a slash. */
  path: string;
  query?: Record<string, QueryValue>;
};

const FILE_SLUG_MAX_LENGTH = 120;
const FILE_HASH_LENGTH = 12;

export function sortedQuery(query: CoingeckoRequest["query"]): [string, string][] {
  return Object.entries(query ?? {})
    .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
    .map(([key, value]): [string, string] => [key, String(value)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The same request always gives the same key, whatever the order of its query params. */
export function requestKey(request: CoingeckoRequest): string {
  const query = new URLSearchParams(sortedQuery(request.query)).toString();
  return query === "" ? request.path : `${request.path}?${query}`;
}

/** One function maps a request to its fixture file name under fixtures/coingecko/. */
export function fixtureName(request: CoingeckoRequest): string {
  const hash = createHash("sha256").update(requestKey(request)).digest("hex").slice(0, FILE_HASH_LENGTH);
  const slug = request.path
    .replace(/^\/+/, "")
    .replace(/\//g, "__")
    .replace(/[^A-Za-z0-9_.-]/g, "_")
    .slice(0, FILE_SLUG_MAX_LENGTH);
  return `${slug}.${hash}.json`;
}

const ONCHAIN_PREFIX = "/onchain";

export function isOnchain(request: CoingeckoRequest): boolean {
  return request.path.startsWith(`${ONCHAIN_PREFIX}/`);
}

/** GeckoTerminal serves the onchain endpoints under the same paths without the `/onchain` prefix. */
export function publicRequestUrl(baseUrl: string, request: CoingeckoRequest): string {
  const path = isOnchain(request) ? request.path.slice(ONCHAIN_PREFIX.length) : request.path;
  return requestUrl(baseUrl, { ...request, path });
}

export function requestUrl(baseUrl: string, request: CoingeckoRequest): string {
  const query = new URLSearchParams(sortedQuery(request.query)).toString();
  return `${baseUrl.replace(/\/+$/, "")}${request.path}${query === "" ? "" : `?${query}`}`;
}
