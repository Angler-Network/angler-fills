import { REPORT_CACHE_KEY } from "@/lib/report/ingest/cache/report-cache-key";
import { NextRequest } from "next/server";
import { vi } from "vitest";

/** Every route handler under app/api, and the MCP endpoint, loaded on demand. */
export const ROUTE_LOADERS = {
  gauge: () => import("@/app/api/gauge/route"),
  health: () => import("@/app/api/health/route"),
  "headline/arm": () => import("@/app/api/headline/arm/route"),
  "headline/backtest": () => import("@/app/api/headline/backtest/route"),
  "headline/guard": () => import("@/app/api/headline/guard/route"),
  mcp: () => import("@/app/mcp/route"),
  "headline/replay": () => import("@/app/api/headline/replay/route"),
  "pretrade/pool": () => import("@/app/api/pretrade/pool/route"),
  "pretrade/prices": () => import("@/app/api/pretrade/prices/route"),
  "report/[wallet]": () => import("@/app/api/report/[wallet]/route"),
  "report/tx/[signature]": () => import("@/app/api/report/tx/[signature]/route"),
  "spot/candles": () => import("@/app/api/spot/candles/route"),
  "spot/pools": () => import("@/app/api/spot/pools/route"),
  "spot/search": () => import("@/app/api/spot/search/route"),
  "swap/quote": () => import("@/app/api/swap/quote/route"),
  "swap/confirm": () => import("@/app/api/swap/confirm/route"),
  "swap/send": () => import("@/app/api/swap/send/route"),
  "swap/transaction": () => import("@/app/api/swap/transaction/route"),
  "[...path]": () => import("@/app/api/[...path]/route"),
};

export type RouteName = keyof typeof ROUTE_LOADERS;

/** Caches kept on `globalThis` so the start-up warm-up and the page heads share them: a fresh module does not reset them. */
const GLOBAL_CACHES = ["headlineBacktestCache", "headlineChipCounts", REPORT_CACHE_KEY] as const;

/** A fresh copy of the route and everything it imports: `getConfig()` and the report and gauge caches live at module level. */
export async function loadRoute<K extends RouteName>(name: K): Promise<Awaited<ReturnType<(typeof ROUTE_LOADERS)[K]>>> {
  vi.resetModules();
  for (const cache of GLOBAL_CACHES) Reflect.deleteProperty(globalThis, cache);
  return (await ROUTE_LOADERS[name]()) as Awaited<ReturnType<(typeof ROUTE_LOADERS)[K]>>;
}

const ORIGIN = "http://localhost:3000";

export function getRequest(
  path: string,
  query: Record<string, string> = {},
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`${ORIGIN}${path}?${new URLSearchParams(query)}`, { headers });
}

export function postRequest(path: string, body: unknown): NextRequest {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return new NextRequest(`${ORIGIN}${path}`, {
    method: "POST",
    body: text,
    headers: { "content-type": "application/json" },
  });
}

export type Answer = { status: number; text: string; body: unknown };

export async function answerOf(response: Response): Promise<Answer> {
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return { status: response.status, text, body };
}
