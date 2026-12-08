import { z } from "zod";

/** The `err` of a failed transaction as the Solana RPC reports it: a name, or an object with one key (`InstructionError`). */
export const transactionErrorSchema = z.union([z.string(), z.record(z.string(), z.unknown())]);
export type TransactionError = z.infer<typeof transactionErrorSchema>;

const NO_SOL = "This wallet has no SOL to pay the network fee.";
const LITTLE_SOL = "This wallet does not hold enough SOL to pay the network fee.";
// Error 6001 of the Jupiter program.
const SLIPPAGE_LOG = /slippage tolerance exceeded|0x1771/i;
const FAILED_PROGRAM_LOG = /^Program \w+ failed: (.+)$/;
const MAX_DETAIL_CHARS = 120;

function lastProgramFailure(logs: readonly string[]): string | undefined {
  for (const line of [...logs].reverse()) {
    const match = FAILED_PROGRAM_LOG.exec(line);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

/**
 * What a failed swap means for the person who would sign it, in plain words. The logs of the simulation say which
 * program failed; a transaction that already ran has only the error.
 */
export function describeTransactionError(error: TransactionError, logs: readonly string[] | null): string {
  const text = (logs ?? []).join("\n");
  // The wallet has some SOL, but less than the fee.
  if (error === "InsufficientFundsForFee") return LITTLE_SOL;
  // The fee payer has no account with SOL in it.
  if (error === "AccountNotFound" || error === "InvalidAccountForFee") return NO_SOL;
  if (error === "BlockhashNotFound")
    return "The transaction expired before it reached the network. Ask for a new quote.";
  if (typeof error !== "string" && "InsufficientFundsForRent" in error) {
    return "The swap would leave your wallet with too little SOL to keep an account open.";
  }
  if (/insufficient lamports/i.test(text)) return "Your wallet does not hold enough SOL for this swap and its fees.";
  if (/insufficient funds/i.test(text)) return "Your wallet does not hold enough of the token you are selling.";
  if (SLIPPAGE_LOG.test(text)) {
    return "The price moved past your slippage limit before the swap could run. Ask for a new quote.";
  }
  const detail = lastProgramFailure(logs ?? []) ?? JSON.stringify(error).slice(0, MAX_DETAIL_CHARS);
  return `The network would reject this swap: ${detail}.`;
}
