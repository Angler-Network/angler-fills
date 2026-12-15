import { API_ERRORS } from "@/lib/api/errors/error-codes";
import { formatPercent } from "@/lib/shared/format";
import { PROVIDERS, REPOSITORY_URL } from "@/lib/shared/links";
import type { RateLimitSettings } from "@/lib/rate-limit/request-limit";
import { mcpToolDocs } from "@/lib/mcp/tool-docs";
import type { ApiRouteDoc } from "./api-docs/api-docs-types";
import { parametersOf } from "./api-docs/openapi";

type Json = Record<string, unknown>;

/** The settings the rules of the numbers quote, so the text never differs from what the app does. */
export type NumberRules = {
  marketPriceMaxGapMinutes: number;
  thinLiquidityTradeShare: string;
  newsDays: number;
};

type LlmsTxtInput = {
  baseUrl: string;
  routes: readonly ApiRouteDoc[];
  rules: NumberRules;
  rateLimit: RateLimitSettings;
};

const PAGES = [
  { path: "/", title: "Landing page", note: "the finding of the default rule and the ways in" },
  { path: "/headline", title: "Headline orders", note: "write a news rule, backtest it, arm it behind a cost guard" },
  { path: "/swap", title: "Swap", note: "price chart, pools and a swap with its expected cost shown before you sign" },
  { path: "/report", title: "My fills", note: "paste a wallet to audit what it paid in slippage and fees" },
  {
    path: "/report/tx",
    title: "Check one transaction",
    note: "paste a swap signature to see what it paid against the market",
  },
] as const;

function parameterLine(parameter: Json): string {
  const { name, required, description } = parameter as { name: string; required: boolean; description?: string };
  return `  - \`${name}\`${required ? " (required)" : " (optional)"}: ${description ?? ""}`;
}

function routeItem(baseUrl: string, route: ApiRouteDoc): string {
  const parameters = parametersOf(route).map(parameterLine);
  return [
    `- [${route.summary}](${baseUrl}${route.example}): \`GET ${route.path}\`. ${route.description}`,
    ...parameters,
  ].join("\n");
}

function rulesSection({ marketPriceMaxGapMinutes, thinLiquidityTradeShare, newsDays }: NumberRules): string[] {
  return [
    "- Entry and exit of a backtest trade: the trade enters at the close of the first minute candle that opens after the app could have known the news (`ingestedAt`, the time Angler ingested it, not `publishedAt`) and exits at the close of the first candle after the holding time. A headline that arrived before the oldest candle read is counted, not run.",
    `- Window of a backtest: the last ${newsDays} days of news, and only the span of candles this run reads. The answer states the span (\`candles.coveredFrom\`, \`candles.coveredTo\`) and what ended it (\`candles.windows\`).`,
    "- Rule lock: before a live backtest builds its result, the server writes the SHA-256 of the rule (every parameter, the window length and the code commit, as `lock.document`) to a Solana memo `angler-fills rule-lock v1 sha256:<hash>`. `lock.status` is `locked` with the memo `signature`, or `not_locked` with the `reason`. Hash `lock.document` (UTF-8, no line break) to check `lock.hash`.",
    "- Cost of a backtest trade: an estimate at today's route, not a past fill. A live answer reads Jupiter quotes at the rule's size: buy, then sell what was bought straight back. The round trip is 1 - back / in (both swaps' price impact and the route's pool fees and spread) plus one network fee per swap, in `quoteCheck.quote.cost` (`roundTripBps`, with `entryBps` and `exitBps`, each swap's impact against a reference quote of about 1 USD plus half the route's fees). Every past trade pays it. Without a quote (demo mode, or a failed read) the labelled fallback is the pool model: the price impact of the size on today's pool liquidity plus the network fee.",
    `- Benchmark of the wallet report (the arrival price): the close of the last full minute before the swap's minute in the same pool. If that candle is missing, the open of the swap's own minute, then the nearest candle within ${marketPriceMaxGapMinutes} minutes; past that the swap has no market price and is counted apart. The fill price comes from the swap's own amounts, never from the price the trade lists.`,
    "- Cost of a reported swap: sold amount times the benchmark of the sold token, minus bought amount times the benchmark of the bought token (price impact, slippage and the pool fee), plus the network fee in USD. `costBps` is that total over the value sold, in basis points. A swap whose price or amount cannot be trusted is listed with its reason and is not in the totals.",
    `- Thin liquidity: a swap whose value is ${formatPercent(thinLiquidityTradeShare)} of the pool's liquidity or more is flagged thin. The liquidity is the pool's today, not at the time of the swap.`,
  ];
}

function errorsIntro(): string {
  return 'Every error of every `/api` route is `{"error": "<code>", "message": "<one sentence>", "fields": {"<name>": "<problem>"}}`. Branch on `error`; show `message`. `fields` is set for `invalid_query` and `invalid_body` only. A 429 or 503 may carry `Retry-After` (seconds). An upstream failure is 503, never 502 or 504.';
}

function errorCodes(): string[] {
  return Object.entries(API_ERRORS).map(([code, { status, meaning }]) => `- \`${code}\` (HTTP ${status}): ${meaning}`);
}

function limitsSection({ windowSeconds, limits, reportCachedPerClient }: RateLimitSettings): string[] {
  const per = `per ${windowSeconds} seconds per client address`;
  return [
    `- Rate limits, ${per}: ${limits.backtest} for the backtest, ${limits.report} for a report that has to be built (${reportCachedPerClient} for a report already in the cache), ${limits.pretrade} for the pre-trade routes, ${limits.spot} for the spot routes, ${limits.gauge} for the gauge and ${limits.guard} for the guard and the order timeline (the news profile counts with the backtest). \`/api/health\` is not limited. Over the limit the answer is 429 \`rate_limited\` with \`Retry-After\`.`,
    "- A report that is not cached takes about 20 seconds to build and is limited for all clients together. Ask again after the `Retry-After` it gives.",
    `- Attribution: show "Data by CoinGecko" (${PROVIDERS.coingecko.url}) wherever you show figures from the answers, and "News by Angler" (${PROVIDERS.angler.url}) for the news.`,
    "- Every answer names the source, endpoint and read time of its figures (`provenance`). In demo mode the same routes serve recordings and `provenance.mode` says `demo`.",
  ];
}

/** The MCP endpoint: what it is, its tools with their inputs, and one client configuration. */
function mcpSection(baseUrl: string, newsDays: number): string[] {
  const url = `${baseUrl}/mcp`;
  const tools = Object.entries(mcpToolDocs(newsDays)).map(
    ([name, { description, inputs }]) => `- \`${name}(${inputs.join(", ")})\`: ${description}`,
  );
  return [
    `A read-only Model Context Protocol server at ${url} (Streamable HTTP, no sessions, no key). No tool signs or sends a transaction. The tools read the same modules as the API routes and count against the same limits, so each returns the figures of the page for the same input. Amounts are decimal strings with the unit in the field name (\`cost_bps\`, \`size_usd\`); every result carries \`sources\` with provider, endpoint and read time, and the attribution "Data by CoinGecko". A failed call is the JSON error described under Errors.`,
    "",
    ...tools,
    "",
    "Client configuration (Claude Code: `claude mcp add --transport http angler-fills " + url + "`):",
    "",
    "```json",
    JSON.stringify({ mcpServers: { "angler-fills": { type: "http", url } } }, null, 2),
    "```",
  ];
}

/** `/llms.txt` in the llmstxt.org format: what the app does, the read routes with an example each, the rules of the numbers, the error codes and the limits. */
export function buildLlmsTxt({ baseUrl, routes, rules, rateLimit }: LlmsTxtInput): string {
  return [
    "# Angler Fills",
    "",
    "> A Solana trading screen where an order can trigger on a news event instead of a price. It backtests a news rule on CoinGecko minute candles, shows what a swap costs before you sign, and audits what a wallet paid in slippage and fees. Every figure names its source and read time.",
    "",
    "Read-only JSON routes return the same figures the pages show. No key, no account. Nothing here signs or sends a transaction, and the app never holds funds. Amounts are decimal strings, never floats, and a field name carries its unit: `costBps` is basis points, `sizeUsd` is USD. Times are ISO 8601 UTC unless a field says Unix seconds.",
    "",
    "## API",
    "",
    `- [OpenAPI document](${baseUrl}/openapi.json): the routes below with every schema and the error codes, as OpenAPI 3.1.`,
    ...routes.map((route) => routeItem(baseUrl, route)),
    "",
    "## MCP",
    "",
    ...mcpSection(baseUrl, rules.newsDays),
    "",
    "## Rules of the numbers",
    "",
    ...rulesSection(rules),
    "",
    "## Errors",
    "",
    errorsIntro(),
    "",
    ...errorCodes(),
    "",
    "## Limits and attribution",
    "",
    ...limitsSection(rateLimit),
    "",
    "## Pages",
    "",
    ...PAGES.map(({ path, title, note }) => `- [${title}](${baseUrl}${path === "/" ? "" : path}): ${note}`),
    "",
    "## Optional",
    "",
    `- [Sitemap](${baseUrl}/sitemap.xml)`,
    `- [Source code](${REPOSITORY_URL}): MIT licensed, with the setup steps and how CoinGecko and Solana are used.`,
    "",
  ].join("\n");
}
