import { describe, expect, it } from "vitest";
import {
  JUPITER_PRICE,
  JUPITER_UNITS,
  LOOKUP_TABLE,
  LOOKUP_TABLES,
  jupiterTransaction,
  readBack,
} from "@/tests/support/swap-transaction";
import { sampleAddress } from "@/tests/support/solana-samples";
import { MAX_COMPUTE_UNITS, MAX_LOADED_BYTES, MAX_TRANSACTION_BYTES } from "../limits";
import {
  SwapRefusal,
  type TransactionBudget,
  decompileSwap,
  ensureRoomForWallet,
  lookupTablesOf,
  readSwap,
  withBudget,
  writableAccounts,
} from "./rebuild";

const TAKER = sampleAddress(1);
const BUDGET = { computeUnits: 200_000, loadedBytes: 1_048_576, microLamports: 20_000n };

function rebuild(transaction: string, budget: TransactionBudget = BUDGET) {
  const compiled = readSwap(transaction, TAKER);
  return withBudget(decompileSwap(compiled, LOOKUP_TABLES), LOOKUP_TABLES, budget);
}

describe("a swap rebuilt with our limits and price", () => {
  const original = jupiterTransaction({ feePayer: TAKER });
  const rebuilt = rebuild(original);

  it("carries the limits and the price we set, once each, in place of the ones Jupiter set", () => {
    expect(readBack(original)).toMatchObject({ computeUnits: JUPITER_UNITS, microLamports: JUPITER_PRICE });
    expect(readBack(rebuilt)).toMatchObject({
      computeUnits: BUDGET.computeUnits,
      loadedBytes: BUDGET.loadedBytes,
      microLamports: BUDGET.microLamports,
    });
  });

  it("puts the budget in front as unit limit, loaded data limit, unit price, then the swap", () => {
    expect(readBack(original).order).toEqual(["budget:2", "budget:3", "swap"]);
    expect(readBack(rebuilt).order).toEqual(["budget:2", "budget:4", "budget:3", "swap"]);
  });

  it("removes every budget instruction the route carried, not only the first of each kind", () => {
    const messy = jupiterTransaction({ feePayer: TAKER, extraBudget: true });
    expect(readBack(messy).order).toEqual(["budget:2", "budget:3", "swap", "budget:2", "budget:1"]);
    expect(readBack(rebuild(messy)).order).toEqual(["budget:2", "budget:4", "budget:3", "swap"]);
    expect(readBack(rebuild(messy)).computeUnits).toBe(BUDGET.computeUnits);
  });

  it("keeps the swap instruction as Jupiter built it: the same program data and the same accounts with the same roles", () => {
    expect(readBack(rebuilt).swaps).toEqual(readBack(original).swaps);
    expect(readBack(rebuilt).swaps).toHaveLength(1);
  });

  it("stays a version 0 transaction that loads accounts from the same lookup table", () => {
    expect(readBack(rebuilt)).toMatchObject({ version: 0, lookupTables: 1 });
    expect(lookupTablesOf(readSwap(rebuilt, TAKER))).toEqual([LOOKUP_TABLE]);
  });

  it("goes out without a price when none is given, for the simulation that measures the swap", () => {
    const probe = rebuild(original, { computeUnits: MAX_COMPUTE_UNITS, loadedBytes: MAX_LOADED_BYTES });
    expect(readBack(probe)).toMatchObject({ computeUnits: MAX_COMPUTE_UNITS, microLamports: undefined });
  });

  it("names the accounts the swap writes to, each once, the wallet included", () => {
    const writable = writableAccounts(decompileSwap(readSwap(original, TAKER), LOOKUP_TABLES));
    expect(writable).toEqual([TAKER, sampleAddress(41), sampleAddress(43), sampleAddress(44)]);
  });
});

describe("the room a swap leaves for the wallet", () => {
  const rebuilt = rebuild(jupiterTransaction({ feePayer: TAKER }));
  const size = Buffer.from(rebuilt, "base64").length;

  it.each([
    ["a margin the transaction leaves free", MAX_TRANSACTION_BYTES - size, true],
    ["a margin one byte larger than what is free", MAX_TRANSACTION_BYTES - size + 1, false],
  ])("%s: %s", (_name, margin, fits) => {
    const check = () => ensureRoomForWallet(rebuilt, margin);
    if (fits) expect(check).not.toThrow();
    else expect(check).toThrow(/too large for the wallet; try a smaller amount or another pair/);
  });
});

describe("a swap the wallet alone cannot sign and pay", () => {
  it.each([
    ["its fee payer is another account: a market maker, as on a JupiterZ route", { feePayer: sampleAddress(2) }],
    ["a second account has to sign it", { feePayer: TAKER, coSigner: sampleAddress(2) }],
  ])("is refused when %s", (_name, built) => {
    expect(() => readSwap(jupiterTransaction(built), TAKER)).toThrow(SwapRefusal);
  });

  it("is refused when the bytes are not a transaction", () => {
    expect(() => readSwap("AQABAgMEBQYH", TAKER)).toThrow(/cannot read/);
  });
});
