import type { TokenChange } from "@/lib/solana/transaction/network-fee-read";
import type { TransactionFacts } from "@/lib/solana/transaction/transaction-facts";
import { SOL_DECIMALS } from "@/lib/solana/tokens";

/** One side of a swap, in base units, always positive. */
export type Leg = { mint: string; units: bigint; decimals: number };

/** A token one signer gained (positive) or paid (negative) in the transaction, in base units. */
export type SignerChange = { owner: string } & Leg;

export type SignerSwap =
  | {
      kind: "swap";
      signer: string;
      /** The signer paid the network fee: it is the transaction's first account. */
      feePayer: boolean;
      sold: Leg;
      bought: Leg;
      /**
       * SOL the signer gained or paid beside a swap of two other tokens (a tip, or rent of an account that is not a token
       * account), in lamports. Not part of the swap's amounts. Zero when SOL is a side of the swap.
       */
      otherSolLamports: bigint;
    }
  | { kind: "not_swap"; changes: SignerChange[] };

function changesOf(signer: string, facts: TransactionFacts, tokens: readonly TokenChange[], solMint: string) {
  const own = tokens
    .filter((change) => change.owner === signer && change.mint !== solMint && change.units !== 0n)
    .map(({ mint, units, decimals }) => ({ owner: signer, mint, units, decimals }));
  const sol = facts.solChanges.find((change) => change.owner === signer)?.lamports ?? 0n;
  return { tokens: own, sol };
}

const abs = (leg: Leg): Leg => ({ ...leg, units: leg.units < 0n ? -leg.units : leg.units });

/**
 * What one signer swapped, from the balance changes of the transaction: one token out and one token in. Wrapped SOL
 * is not a token here: SOL is counted once, from `solChanges`, so a swap that wraps and unwraps SOL nets to its SOL
 * side. With one token out and one in, SOL is not a side and a SOL change beside them is kept apart. With one token
 * and a SOL change of the other sign, SOL is the other side. The signers are tried in order, the fee payer first,
 * because a relayer can pay the fee of another signer's swap. The fee is never in the amounts.
 */
export function signerSwap(facts: TransactionFacts, tokens: readonly TokenChange[], solMint: string): SignerSwap {
  const changes: SignerChange[] = [];
  for (const [index, signer] of facts.signers.entries()) {
    const own = changesOf(signer, facts, tokens, solMint);
    const sol: SignerChange = { owner: signer, mint: solMint, units: own.sol, decimals: SOL_DECIMALS };
    changes.push(...own.tokens, ...(own.sol === 0n ? [] : [sol]));
    const out = own.tokens.filter((change) => change.units < 0n);
    const into = own.tokens.filter((change) => change.units > 0n);
    const swap = { kind: "swap", signer, feePayer: index === 0 } as const;
    const [paid] = out;
    const [got] = into;
    if (out.length === 1 && into.length === 1 && paid !== undefined && got !== undefined) {
      return { ...swap, sold: abs(paid), bought: abs(got), otherSolLamports: own.sol };
    }
    const [only] = own.tokens;
    if (own.tokens.length !== 1 || only === undefined || own.sol === 0n || own.sol < 0n === only.units < 0n) continue;
    const [sold, bought] = only.units < 0n ? [only, sol] : [sol, only];
    return { ...swap, sold: abs(sold), bought: abs(bought), otherSolLamports: 0n };
  }
  return { kind: "not_swap", changes };
}
