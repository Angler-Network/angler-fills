import { backtestUrl } from "@/lib/headline/schema/api";
import type { Rule } from "@/lib/headline/types";
import type { Provenance } from "@/lib/shared/provenance";

/** A source as the tool outputs name it: the provider, the endpoint and the read time of the figures. */
export function sourceOf(provider: string, provenance: Provenance) {
  return { provider, endpoint: provenance.endpoint, read_at: provenance.readAt, mode: provenance.mode };
}

/** The headline page that runs the same rule: its link carries the same parameters as the backtest route. */
export function headlinePageUrl(origin: string, rule: Rule): string {
  const url = new URL(backtestUrl(rule), origin);
  url.pathname = "/headline";
  return url.toString();
}

export const reportPageUrl = (origin: string, wallet: string): string => `${origin}/report/${wallet}`;

export const swapPageUrl = (origin: string, token: string): string =>
  `${origin}/swap?${new URLSearchParams({ token })}`;
