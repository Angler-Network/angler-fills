import { getBase64Encoder } from "@solana/kit";
import { poolRuleOf } from "@/lib/spot/env";
import { z } from "zod";
import { fromBaseUnits, toBaseUnits } from "@/lib/shared/base-units";
import { getPoolTrades } from "@/lib/coingecko/pool-trades";
import { tokenPools } from "@/lib/coingecko/token-pools";
import { getConfig } from "@/lib/config/config";
import { fetchQuote, fetchSwapTransaction } from "@/lib/jupiter/client";
import { transactionRequestSchema } from "@/lib/jupiter/requests";
import { MAX_COMPUTE_UNITS } from "@/lib/swap/limits";
import { rpcCall } from "@/lib/solana/rpc";
import { shortAddress, USDC } from "@/lib/solana/tokens";
import { mainPool } from "@/lib/spot/main-pool";
import { topLevelPrograms, unlistedPrograms } from "@/lib/swap/programs";
import { prepareSwap } from "@/lib/swap/prepare";

// Run with `COINGECKO_API_KEY=... pnpm simulate:swap [token mint] [size in USDC]`. It proves the swap of an armed rule
// up to the signature, and spends nothing: a real Jupiter quote, the swap transaction Jupiter builds for it, that
// transaction rebuilt with the limits and the price the swap route sets, and the RPC's simulateTransaction of the rebuilt
// bytes (the one the route runs before the wallet is asked) with sigVerify off and the blockhash replaced. The payer is a public wallet picked from the recent
// trades of the token's pool (Coingecko) that holds the input token. Nobody signs, and no key of ours is used.

const CANDIDATES_CHECKED = 25;
const MIN_PAYER_LAMPORTS = 10_000_000;
const RPC_PAUSE_MS = 400;

const config = getConfig();
const liveCalls = { coingecko: 0, jupiter: 0, rpc: 0 };

async function rpc<T>(method: string, params: unknown[], schema: z.ZodType<T>): Promise<T> {
  liveCalls.rpc += 1;
  return rpcCall(method, params, schema, config);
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
  const pool = withUsdc ?? mainPool(pools, token, poolRuleOf(config.spot)).pool;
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

  // The route's own build: the transaction is rebuilt with limits and a price from its simulation, and simulated as it is
  // handed to the wallet. Its RPC calls: the lookup tables, the measuring simulation, the recent fees, the final simulation.
  liveCalls.rpc += 4;
  const prepared = await prepareSwap(transaction, request.userPublicKey, config);
  if (!prepared.ok) {
    console.log(`Simulation: err, ${prepared.reason}`);
    console.log(`Live calls: ${JSON.stringify(liveCalls)}`);
    process.exitCode = 1;
    return;
  }
  const { measured, budget } = prepared;
  console.log(
    `Measured at ${MAX_COMPUTE_UNITS} units: ${measured.unitsConsumed ?? "no"} units used, ${measured.loadedAccountsDataSize ?? "no"} bytes of account data loaded`,
  );
  console.log(
    `Limits set: ${budget.computeUnits} units, ${budget.loadedBytes} bytes of account data, price ${budget.microLamports} micro-lamports per unit (at most ${(BigInt(budget.computeUnits) * budget.microLamports) / 1_000_000n} lamports of priority fee)`,
  );
  const programs = topLevelPrograms(new Uint8Array(getBase64Encoder().encode(prepared.transaction))) ?? [];
  const unlisted = unlistedPrograms(programs, config.swap.allowedPrograms);
  console.log(
    `Programs: ${[...new Set(programs)].map(shortAddress).join(", ")}; not on SWAP_ALLOWED_PROGRAMS: ${unlisted.length === 0 ? "none" : unlisted.join(", ")}`,
  );
  console.log("Simulation of the rebuilt bytes: err=null");
  console.log(`Live calls: ${JSON.stringify(liveCalls)}`);
  if (unlisted.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Simulation failed.");
  process.exit(1);
});
