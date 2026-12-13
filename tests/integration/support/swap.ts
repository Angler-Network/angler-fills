import Decimal from "decimal.js";
import quoteExample from "@/lib/jupiter/quote.example.json";
import { sampleAddress } from "@/lib/test/solana-samples";
import { LOOKUP_TABLES, jupiterTransaction } from "@/lib/test/swap-transaction";
import { fakeRpc, simulation, type RpcAnswer } from "./fake-rpc";
import { type UpstreamHandler, jsonResponse, timeout } from "./fake-upstream";

export const WALLET = sampleAddress(1);
export const JUPITER_TRANSACTION = jupiterTransaction({ feePayer: WALLET });
export const SWAP_TRANSACTION = { swapTransaction: JUPITER_TRANSACTION, lastValidBlockHeight: 412_345_678 };

/** What the browser gets when Jupiter fails: its own text passes only for a rejected request. */
export const JUPITER_FAILURES: {
  name: string;
  handler: UpstreamHandler;
  status: number;
  code: string;
  message: string;
}[] = [
  {
    name: "rate limits",
    handler: () => jsonResponse({ error: "Rate limit exceeded" }, 429),
    status: 429,
    code: "rate_limited",
    message: "The swap service is busy. Try again in a moment.",
  },
  {
    name: "answers 500 with an internal message",
    handler: () => jsonResponse({ error: "upstream db at 10.0.0.7 is down" }, 500),
    status: 503,
    code: "upstream_failed",
    message: "The swap service is unavailable.",
  },
  {
    name: "refuses the key",
    handler: () => jsonResponse({ error: "Unauthorized" }, 401),
    status: 503,
    code: "upstream_failed",
    message: "The swap service is unavailable.",
  },
  {
    name: "times out",
    handler: timeout,
    status: 503,
    code: "upstream_failed",
    message: "The swap service took too long to answer.",
  },
  {
    name: "sends a body that is not a quote",
    handler: () => jsonResponse({ unexpected: true }),
    status: 503,
    code: "upstream_failed",
    message: "Jupiter returned a response this app does not understand.",
  },
  {
    name: "finds no route",
    handler: () => jsonResponse({ error: "Could not find any route", errorCode: "COULD_NOT_FIND_ANY_ROUTE" }, 400),
    status: 400,
    code: "swap_rejected",
    message: "Could not find any route",
  },
];

/** Fees paid on the swap's accounts in recent slots: a slot nobody paid in, then four that were. */
const RECENT_FEES = [0, 30_000, 40_000, 50_000, 100_000].map((prioritizationFee) => ({ slot: 1, prioritizationFee }));

/** The RPC of a swap that runs: the lookup table of the route, recent fees, and a simulation that passes. */
export function swapRpc(simulate: (call: number) => RpcAnswer = () => simulation(null)) {
  let simulations = 0;
  return fakeRpc({
    getMultipleAccounts: () => ({
      result: {
        value: Object.values(LOOKUP_TABLES).map((addresses) => ({
          data: { parsed: { type: "lookupTable", info: { addresses } } },
        })),
      },
    }),
    getRecentPrioritizationFees: () => ({ result: RECENT_FEES }),
    simulateTransaction: () => simulate(++simulations),
  });
}

export const RUNS = swapRpc();

export function jupiter(quote: unknown = quoteExample): UpstreamHandler {
  return ({ url }) => (url.pathname.endsWith("/quote") ? jsonResponse(quote) : jsonResponse(SWAP_TRANSACTION));
}

/** A quote of whatever the app asks: its mints and amount in, and `outPerIn` times that amount out, rounded down. */
export function quotingAt(outPerIn: string): UpstreamHandler {
  return ({ url }) => {
    const inAmount = url.searchParams.get("amount") ?? "";
    const outAmount = new Decimal(inAmount).times(outPerIn).floor().toFixed();
    return jsonResponse({
      ...quoteExample,
      inputMint: url.searchParams.get("inputMint"),
      outputMint: url.searchParams.get("outputMint"),
      inAmount,
      outAmount,
      otherAmountThreshold: outAmount,
      routePlan: [{ swapInfo: { label: "Fake DEX" } }],
    });
  };
}

/**
 * A quote that knows its direction and its size: USDC in buys `outPerUsdcUnit` base units of the token per base unit,
 * the token in sells back at the inverse rate, and an amount above `sizeFromUsdcUnits` (in USDC base units, or the
 * token amount it buys) loses `sizeImpact` of its output. A $1 reference stays under it, so a trade's size costs
 * exactly `sizeImpact` on each swap.
 */
export function sizedQuoting(
  outPerUsdcUnit: string,
  sizeImpact: string,
  sizeFromUsdcUnits: string,
  usdcMint: string,
): UpstreamHandler {
  return ({ url }) => {
    const inAmount = url.searchParams.get("amount") ?? "";
    const buying = url.searchParams.get("inputMint") === usdcMint;
    const rate = buying ? new Decimal(outPerUsdcUnit) : new Decimal(1).div(outPerUsdcUnit);
    const from = buying ? new Decimal(sizeFromUsdcUnits) : new Decimal(sizeFromUsdcUnits).times(outPerUsdcUnit);
    const impact = new Decimal(inAmount).gte(from) ? new Decimal(1).minus(sizeImpact) : new Decimal(1);
    const outAmount = new Decimal(inAmount).times(rate).times(impact).floor().toFixed();
    return jsonResponse({
      ...quoteExample,
      inputMint: url.searchParams.get("inputMint"),
      outputMint: url.searchParams.get("outputMint"),
      inAmount,
      outAmount,
      otherAmountThreshold: outAmount,
      routePlan: [{ swapInfo: { label: "Fake DEX" } }],
    });
  };
}

export function simulationsOf(calls: { url: URL; body?: string | undefined }[]) {
  return calls
    .map((call) => JSON.parse(call.body ?? "{}") as { method?: string; params?: unknown[] })
    .filter((call) => call.method === "simulateTransaction");
}
