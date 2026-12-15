import type Decimal from "decimal.js";
import { type BuiltBacktest, backtestUrl } from "@/lib/headline/schema/api";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import type { Rule } from "@/lib/headline/types";
import { Money, parseDecimal, toDecimalString } from "@/lib/shared/money";

/** One rule of the landing's grid and its backtest, as the Headline Orders page shows it for the rule's link. */
export type RuleRun = { rule: Rule; response: BuiltBacktest };

/** What the landing card says about its rule. Every figure is a total of the backtest's own result. */
export type Featured =
  /** The rule traded at least `HEADLINE_MIN_TRADES` times, its edge check passed, and it made money after cost. */
  | { kind: "edge"; rule: Rule; symbol: string; taken: number; netPnlUsd: string; hitRate: string | null }
  /**
   * No rule had an edge, and the trades its guard blocked would have lost money in total after fees: their count, how
   * many of them would have gained, and that net loss (a positive amount), the same net the backtest page shows.
   */
  | { kind: "guard"; rule: Rule; symbol: string; blocked: number; gained: number; avoidedLossUsd: string }
  /** Neither: the card shows the rule's medians alone. */
  | { kind: "plain"; rule: Rule; symbol: string };

const BLOCKED = new Set(["blocked_by_cost", "blocked_no_edge"]);

function sum(values: readonly Decimal[]): Decimal {
  return values.reduce((total, value) => total.plus(value), new Money(0));
}

/** The card of one run: its edge when it has one that paid, else the net loss of the trades its guard blocked. */
export function featureOf({ rule, response }: RuleRun, minTrades: number): Featured {
  const { totals, edge, trades } = response.result;
  const symbol = response.token.symbol;
  const net = parseDecimal(totals.netPnlUsd);
  if (totals.taken >= minTrades && edge.verdict === "edge" && net.gt(0)) {
    return { kind: "edge", rule, symbol, taken: totals.taken, netPnlUsd: totals.netPnlUsd, hitRate: totals.hitRate };
  }
  const blocked = trades
    .filter(isPricedTrade)
    .filter((trade) => BLOCKED.has(trade.status))
    .map((trade) => parseDecimal(trade.netUsd));
  const blockedNet = sum(blocked);
  // Every blocked trade counts, the gains with the losses: only a net loss is a saving to show.
  if (!blockedNet.lt(0)) return { kind: "plain", rule, symbol };
  return {
    kind: "guard",
    rule,
    symbol,
    blocked: blocked.length,
    gained: blocked.filter((value) => value.gt(0)).length,
    avoidedLossUsd: toDecimalString(blockedNet.abs()),
  };
}

/**
 * The rule the landing features: of the runs whose edge paid, the one with the best net after cost (more trades break a
 * tie). With none, the preferred rule (the page's default) framed by what its guard did, or the first run when the
 * preferred one was not run. Null with no run.
 */
export function selectFeatured(runs: readonly RuleRun[], minTrades: number, preferred: Rule): Featured | null {
  const edges = runs
    .map((run) => featureOf(run, minTrades))
    .flatMap((featured) => (featured.kind === "edge" ? [featured] : []))
    .sort((a, b) => parseDecimal(b.netPnlUsd).comparedTo(parseDecimal(a.netPnlUsd)) || b.taken - a.taken);
  const [best] = edges;
  if (best !== undefined) return best;
  const fallback = runs.find((run) => backtestUrl(run.rule) === backtestUrl(preferred)) ?? runs[0];
  return fallback === undefined ? null : featureOf(fallback, minTrades);
}

/** The grid of rules a refresh runs: each offered token in turn, every importance and holding time, at most `max`. */
export function featureGrid(
  tokens: readonly string[],
  settings: { minImportance: readonly number[]; holdingMinutes: readonly number[]; max: number },
  base: Omit<Rule, "token" | "minImportance" | "holdingMinutes">,
): Rule[] {
  // Token by token: the rules of one token share its news and most of its candle windows, so they cost fewer calls.
  return tokens
    .flatMap((token) =>
      settings.minImportance.flatMap((minImportance) =>
        settings.holdingMinutes.map((holdingMinutes): Rule => ({ ...base, token, minImportance, holdingMinutes })),
      ),
    )
    .slice(0, settings.max);
}
