import { getCompiledTransactionMessageDecoder, getTransactionDecoder } from "@solana/kit";

/**
 * The programs a transaction calls at its top level, from its wire bytes. Null for a version 1 transaction, whose
 * instructions this reader does not take apart (Jupiter builds version 0). A program is always a static account.
 */
export function topLevelPrograms(transaction: Uint8Array): string[] | null {
  const { messageBytes } = getTransactionDecoder().decode(transaction);
  const message = getCompiledTransactionMessageDecoder().decode(messageBytes);
  if (message.version === 1) return null;
  return message.instructions.map((instruction) => message.staticAccounts[instruction.programAddressIndex] ?? "");
}

/** The programs of the transaction that are not on the list. */
export function unlistedPrograms(programs: readonly string[], allowed: readonly string[]): string[] {
  return programs.filter((program) => !allowed.includes(program));
}
