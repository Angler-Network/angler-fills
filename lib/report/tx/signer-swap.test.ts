import { describe, expect, it } from "vitest";
import type { TokenChange } from "@/lib/solana/transaction/network-fee-read";
import type { TransactionFacts } from "@/lib/solana/transaction/transaction-facts";
import { REPORT_SOL, REPORT_USDC } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { signerSwap } from "./signer-swap";

const PAYER = sampleAddress(1);
const OTHER = sampleAddress(2);
const TOKEN = sampleAddress(3);

function facts(sol: Record<string, bigint>, signers = [PAYER]): TransactionFacts {
  return {
    blockTime: 1,
    failed: false,
    signers,
    solChanges: signers.map((owner) => ({ owner, lamports: sol[owner] ?? 0n })),
  };
}

const token = (owner: string, mint: string, units: bigint, decimals = 6): TokenChange => ({
  owner,
  mint,
  units,
  decimals,
});

describe("signerSwap", () => {
  it.each([
    {
      name: "a token sold for USDC: one token out, one in",
      facts: facts({}),
      tokens: [token(PAYER, TOKEN, -5_000_000n), token(PAYER, REPORT_USDC, 2_000_000n)],
      sold: { mint: TOKEN, units: 5_000_000n },
      bought: { mint: REPORT_USDC, units: 2_000_000n },
      otherSol: 0n,
    },
    {
      name: "native SOL bought: the token out and the SOL in, the fee already left out",
      facts: facts({ [PAYER]: 1_500_000_000n }),
      tokens: [token(PAYER, TOKEN, -5_000_000n)],
      sold: { mint: TOKEN, units: 5_000_000n },
      bought: { mint: REPORT_SOL, units: 1_500_000_000n },
      otherSol: 0n,
    },
    {
      name: "SOL paid through a wrapped SOL account: the wrapped balance is not counted again",
      facts: facts({ [PAYER]: -1_000_000_000n }),
      tokens: [token(PAYER, REPORT_SOL, -1_000_000_000n, 9), token(PAYER, TOKEN, 7_000_000n)],
      sold: { mint: REPORT_SOL, units: 1_000_000_000n },
      bought: { mint: TOKEN, units: 7_000_000n },
      otherSol: 0n,
    },
    {
      name: "two tokens swapped and a tip paid in SOL: the tip is kept apart",
      facts: facts({ [PAYER]: -10_000n }),
      tokens: [token(PAYER, TOKEN, -5_000_000n), token(PAYER, REPORT_USDC, 2_000_000n)],
      sold: { mint: TOKEN, units: 5_000_000n },
      bought: { mint: REPORT_USDC, units: 2_000_000n },
      otherSol: -10_000n,
    },
    {
      name: "a relayer paid the fee: the second signer swapped",
      facts: facts({}, [PAYER, OTHER]),
      tokens: [token(OTHER, TOKEN, -5_000_000n), token(OTHER, REPORT_USDC, 2_000_000n)],
      sold: { mint: TOKEN, units: 5_000_000n },
      bought: { mint: REPORT_USDC, units: 2_000_000n },
      otherSol: 0n,
    },
  ])("$name", ({ facts: given, tokens, sold, bought, otherSol }) => {
    const swap = signerSwap(given, tokens, REPORT_SOL);
    if (swap.kind !== "swap") throw new Error("expected a swap");
    expect(swap.sold).toMatchObject(sold);
    expect(swap.bought).toMatchObject(bought);
    expect(swap.otherSolLamports).toBe(otherSol);
  });

  it.each([
    { name: "a plain SOL transfer", facts: facts({ [PAYER]: -1_000_000n }), tokens: [] },
    {
      name: "a token sent away with nothing back",
      facts: facts({}),
      tokens: [token(PAYER, TOKEN, -5_000_000n)],
    },
    {
      name: "a token and SOL both received (an airdrop and a refund)",
      facts: facts({ [PAYER]: 2_000_000n }),
      tokens: [token(PAYER, TOKEN, 5_000_000n)],
    },
    {
      name: "two tokens paid for one",
      facts: facts({}),
      tokens: [token(PAYER, TOKEN, -1n), token(PAYER, sampleAddress(4), -1n), token(PAYER, REPORT_USDC, 1n)],
    },
    {
      name: "a swap of an account that did not sign",
      facts: facts({}),
      tokens: [token(OTHER, TOKEN, -5_000_000n), token(OTHER, REPORT_USDC, 2_000_000n)],
    },
  ])("is not a swap: $name", ({ facts: given, tokens }) => {
    expect(signerSwap(given, tokens, REPORT_SOL).kind).toBe("not_swap");
  });
});
