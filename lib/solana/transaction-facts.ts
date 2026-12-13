import { z } from "zod";

const balance = z.object({
  accountIndex: z.number().int().nonnegative(),
  mint: z.string(),
  owner: z.string().optional(),
});

const lamports = z.array(z.number().int().nonnegative());

const factsSchema = z.object({
  result: z.object({
    blockTime: z.number().int().nullish(),
    transaction: z.object({
      message: z.object({
        accountKeys: z.array(z.string()).min(1),
        header: z.object({ numRequiredSignatures: z.number().int().positive() }),
      }),
    }),
    meta: z.object({
      fee: z.number().int().nonnegative(),
      err: z.unknown(),
      preBalances: lamports,
      postBalances: lamports,
      preTokenBalances: z.array(balance).nullish(),
      postTokenBalances: z.array(balance).nullish(),
    }),
  }),
});

/** What a transaction says about who signed it and what SOL each signer gained or paid. */
export type TransactionFacts = {
  /** Unix seconds of the block, or null when the RPC does not know it. */
  blockTime: number | null;
  /** The program failed: the fee was paid and nothing else changed hands. */
  failed: boolean;
  /** The accounts that signed, the fee payer first. */
  signers: string[];
  /**
   * For each signer, the SOL it gained (positive) or paid, in lamports, without the fee: its own lamports plus those
   * of the token accounts it owns. Wrapping SOL, and rent put into or taken out of its token accounts, move lamports
   * between those accounts and cancel, so wrapped and native SOL are counted once.
   */
  solChanges: { owner: string; lamports: bigint }[];
};

type Answer = z.infer<typeof factsSchema>["result"];

function lamportChange(meta: Answer["meta"], index: number): bigint {
  return BigInt(meta.postBalances[index] ?? 0) - BigInt(meta.preBalances[index] ?? 0);
}

function solChangeOf(meta: Answer["meta"], signer: string, index: number): bigint {
  const ownedAccounts = new Set(
    [...(meta.preTokenBalances ?? []), ...(meta.postTokenBalances ?? [])]
      .filter((entry) => entry.owner === signer)
      .map((entry) => entry.accountIndex),
  );
  const fee = index === 0 ? BigInt(meta.fee) : 0n;
  let change = lamportChange(meta, index) + fee;
  for (const account of ownedAccounts) change += lamportChange(meta, account);
  return change;
}

/** The facts of a `getTransaction` answer (json encoding), or null when the answer does not hold them. */
export function transactionFacts(body: unknown): TransactionFacts | null {
  const parsed = factsSchema.safeParse(body);
  if (!parsed.success) return null;
  const { blockTime, transaction, meta } = parsed.data.result;
  const signers = transaction.message.accountKeys.slice(0, transaction.message.header.numRequiredSignatures);
  return {
    blockTime: blockTime ?? null,
    failed: meta.err !== null && meta.err !== undefined,
    signers,
    solChanges: signers.map((owner, index) => ({ owner, lamports: solChangeOf(meta, owner, index) })),
  };
}
