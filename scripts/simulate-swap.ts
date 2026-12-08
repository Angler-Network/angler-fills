import { z } from "zod";
import { fromBaseUnits, toBaseUnits } from "@/lib/base-units";
import { getPoolTrades } from "@/lib/coingecko/pool-trades";
import { tokenPools } from "@/lib/coingecko/token-pools";
import { getConfig } from "@/lib/config";
import { fetchQuote, fetchSwapTransaction } from "@/lib/jupiter/client";
import { transactionRequestSchema } from "@/lib/jupiter/requests";
import { shortAddress, USDC } from "@/lib/solana/tokens";
import { defaultPool } from "@/lib/spot/pools";

// Run with `COINGECKO_API_KEY=... pnpm simulate:swap [token mint] [size in USDC]`. It proves the swap of an armed rule
// up to the signature, and spends nothing: a real Jupiter quote, the swap transaction Jupiter builds for it, and the RPC's
// simulateTransaction with sigVerify off and the blockhash replaced. The payer is a public wallet picked from the recent
// trades of the token's pool (Coingecko) that holds the input token. Nobody signs, and no key of ours is used.

const CANDIDATES_CHECKED = 25;
const MIN_PAYER_LAMPORTS = 10_000_000;
const RPC_PAUSE_MS = 400;

const config = getConfig();
const liveCalls = { coingecko: 0, jupiter: 0, rpc: 0 };

async function rpc<T>(method: string, params: unknown[], schema: z.ZodType<T>): Promise<T> {
  liveCalls.rpc += 1;
  const response = await fetch(config.solanaRpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(config.upstreamTimeoutMs),
  });
  const body = z.object({ result: schema }).parse(await response.json());
  return body.result;
}

const tokenAccounts = z.object({
  value: z.array(
    z.object({
      account: z.object({
        data: z.object({ parsed: z.object({ info: z.object({ tokenAmount: z.object({ amount: z.string() }) }) }) }),
      }),
    }),
  ),
});

async function usdcBalance(owner: string): Promise<bigint> {
  const accounts = await rpc(
    "getTokenAccountsByOwner",
    [owner, { mint: USDC.mint }, { encoding: "jsonParsed" }],
    tokenAccounts,
  );
  return accounts.value.reduce((sum, item) => sum + BigInt(item.account.data.parsed.info.tokenAmount.amount), 0n);
}

async function pickPayer(token: string, needed: bigint): Promise<{ address: string; usdc: bigint; lamports: number }> {
  liveCalls.coingecko += 1;
  const pools = await tokenPools({ tokenAddress: token }, config);
  const withUsdc = pools.find((pool) => pool.baseToken.address === USDC.mint || pool.quoteToken.address === USDC.mint);
  const pool = withUsdc ?? defaultPool(pools, token).pool;
  if (pool === undefined) throw new Error("Coingecko lists no pool for the token.");
  liveCalls.coingecko += 1;
  const { trades } = await getPoolTrades({ poolAddress: pool.address }, config);
  console.log(`Pool ${pool.name} (${shortAddress(pool.address)}): ${trades.length} recent trades`);
  const candidates = [...new Set(trades.map((trade) => trade.txFromAddress))].slice(0, CANDIDATES_CHECKED);
  for (const address of candidates) {
    await new Promise((resolve) => setTimeout(resolve, RPC_PAUSE_MS));
    const usdc = await usdcBalance(address).catch(() => 0n);
    if (usdc < needed) continue;
    const lamports = await rpc(
      "getBalance",
      [address],
      z.object({ value: z.number() }).transform((r) => r.value),
    );
    if (lamports >= MIN_PAYER_LAMPORTS) return { address, usdc, lamports };
  }
  throw new Error(
    `None of ${candidates.length} traders holds ${fromBaseUnits(String(needed), USDC.decimals)} USDC and SOL for fees. Try a smaller size.`,
  );
}

const simulation = z.object({
  value: z.object({
    err: z.unknown().nullable(),
    logs: z.array(z.string()).nullable(),
    unitsConsumed: z.number().optional(),
  }),
});

async function main(): Promise<void> {
  if (config.demoMode) throw new Error("COINGECKO_API_KEY is needed: the payer comes from Coingecko pool trades.");
  const token = process.argv[2] ?? config.defaultTokenMint;
  const sizeUsdc = process.argv[3] ?? config.headline.defaults.sizeUsd;
  const amount = toBaseUnits(sizeUsdc, USDC.decimals);
  if (amount === null) throw new Error("The size is not a positive amount.");

  const payer = await pickPayer(token, BigInt(amount));
  console.log(
    `Payer ${shortAddress(payer.address)}: ${fromBaseUnits(String(payer.usdc), USDC.decimals)} USDC, ${payer.lamports} lamports (public wallet, read only)`,
  );

  liveCalls.jupiter += 2;
  const quote = await fetchQuote({ inputMint: USDC.mint, outputMint: token, amount });
  console.log(
    `Quote: ${quote.inAmount} in, ${quote.outAmount} out, min ${quote.otherAmountThreshold}, slippage ${quote.slippageBps} bps, impact ${quote.priceImpactPct}`,
  );
  const request = transactionRequestSchema.parse({ quote, userPublicKey: payer.address });
  const { transaction } = await fetchSwapTransaction(request.quote, request.userPublicKey);

  const result = await rpc(
    "simulateTransaction",
    [transaction, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" }],
    simulation,
  );
  console.log(
    `Simulation: err=${JSON.stringify(result.value.err)}, unitsConsumed=${result.value.unitsConsumed ?? "n/a"}`,
  );
  console.log((result.value.logs ?? []).slice(-4).join("\n"));
  console.log(`Live calls: ${JSON.stringify(liveCalls)}`);
  if (result.value.err !== null) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Simulation failed.");
  process.exit(1);
});
