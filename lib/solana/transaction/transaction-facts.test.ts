import { describe, expect, it } from "vitest";
import { REPORT_SOL } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { transactionFacts } from "./transaction-facts";

const PAYER = sampleAddress(1);
const SIGNER = sampleAddress(2);
const TOKEN = sampleAddress(3);
const FEE = 5_000;
const SOL = 1_000_000_000;
const RENT = 2_039_280;

type Balance = { accountIndex: number; mint: string; owner: string; amount: string };

/** A `getTransaction` answer with the fields the facts read; account 0 pays the fee. */
function answer({
  pre,
  post,
  preTokens = [],
  postTokens = [],
  signers = 1,
  err = null,
}: {
  pre: number[];
  post: number[];
  preTokens?: Balance[];
  postTokens?: Balance[];
  signers?: number;
  err?: unknown;
}) {
  const tokens = (list: Balance[]) =>
    list.map(({ accountIndex, mint, owner, amount }) => ({
      accountIndex,
      mint,
      owner,
      uiTokenAmount: { amount, decimals: 9 },
    }));
  return {
    result: {
      blockTime: 1_795_411_357,
      transaction: {
        signatures: Array.from({ length: signers }, (_, index) => `sig${index}`),
        message: {
          accountKeys: [PAYER, SIGNER, sampleAddress(5), sampleAddress(6)],
          header: { numRequiredSignatures: signers },
        },
      },
      meta: {
        fee: FEE,
        err,
        preBalances: pre,
        postBalances: post,
        preTokenBalances: tokens(preTokens),
        postTokenBalances: tokens(postTokens),
      },
    },
  };
}

describe("transactionFacts", () => {
  it.each([
    {
      name: "native SOL paid, with the rent of a new token account left out",
      body: answer({
        pre: [10 * SOL, 0, 0],
        post: [10 * SOL - SOL - FEE - RENT, 0, RENT],
        postTokens: [{ accountIndex: 2, mint: TOKEN, owner: PAYER, amount: "7" }],
      }),
      sol: -SOL,
    },
    {
      name: "SOL wrapped in a temporary account closed in the same transaction: counted once",
      body: answer({ pre: [10 * SOL, 0, 0], post: [10 * SOL - SOL - FEE, 0, 0] }),
      sol: -SOL,
    },
    {
      name: "SOL paid from a wrapped SOL account that stays: its lamports count, not twice",
      body: answer({
        pre: [10 * SOL, 0, 3 * SOL + RENT],
        post: [10 * SOL - FEE, 0, 2 * SOL + RENT],
        preTokens: [{ accountIndex: 2, mint: REPORT_SOL, owner: PAYER, amount: String(3 * SOL) }],
        postTokens: [{ accountIndex: 2, mint: REPORT_SOL, owner: PAYER, amount: String(2 * SOL) }],
      }),
      sol: -SOL,
    },
    {
      name: "SOL received into a wrapped account that is closed: the closed account's rent comes back and cancels",
      body: answer({
        pre: [10 * SOL, 0, RENT],
        post: [10 * SOL + 2 * SOL + RENT - FEE, 0, 0],
        preTokens: [{ accountIndex: 2, mint: REPORT_SOL, owner: PAYER, amount: "0" }],
      }),
      sol: 2 * SOL,
    },
  ])("$name", ({ body, sol }) => {
    const facts = transactionFacts(body);
    expect(facts?.solChanges).toEqual([{ owner: PAYER, lamports: BigInt(sol) }]);
    expect(facts).toMatchObject({ blockTime: 1_795_411_357, failed: false, signers: [PAYER] });
  });

  it("charges the fee to the payer only, when another signer swapped", () => {
    const facts = transactionFacts(answer({ pre: [SOL, SOL], post: [SOL - FEE, SOL + SOL], signers: 2 }));
    expect(facts?.solChanges).toEqual([
      { owner: PAYER, lamports: 0n },
      { owner: SIGNER, lamports: BigInt(SOL) },
    ]);
  });

  it.each([
    {
      name: "a failed transaction",
      body: answer({ pre: [SOL], post: [SOL - FEE], err: { InstructionError: [0, "x"] } }),
      failed: true,
    },
    { name: "a transaction that went through", body: answer({ pre: [SOL], post: [SOL - FEE] }), failed: false },
  ])("says whether the program failed: $name", ({ body, failed }) => {
    expect(transactionFacts(body)?.failed).toBe(failed);
  });

  it.each([null, {}, { result: null }, { result: { meta: {} } }])("has no facts for %j", (body) => {
    expect(transactionFacts(body)).toBeNull();
  });
});
