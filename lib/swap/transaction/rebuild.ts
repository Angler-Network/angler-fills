import {
  type AddressesByLookupTableAddress,
  type CompiledTransactionMessage,
  type CompiledTransactionMessageWithLifetime,
  type TransactionMessage,
  type TransactionMessageWithFeePayer,
  type TransactionMessageWithLifetime,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  decompileTransactionMessage,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  isWritableRole,
  pipe,
  setTransactionMessageComputeUnitLimit,
  setTransactionMessageComputeUnitPrice,
  setTransactionMessageLoadedAccountsDataSizeLimit,
} from "@solana/kit";
import { MAX_TRANSACTION_BYTES } from "../limits";

/** A swap this app will not offer to the wallet, in words for the person who would have signed it. */
export class SwapRefusal extends Error {}

const COMPUTE_BUDGET_PROGRAM = "ComputeBudget111111111111111111111111111111";
const TOO_LARGE = "This route is too large for the wallet; try a smaller amount or another pair.";
const UNREADABLE = "Jupiter returned a transaction this app cannot read.";
const NOT_VERSION_0 = "Jupiter returned a transaction version this app does not rebuild.";
const NOT_TAKER_ALONE =
  "The route needs a fee payer or a signature other than your wallet's. This app only swaps what your wallet alone signs and pays.";

type CompiledMessage = CompiledTransactionMessage & CompiledTransactionMessageWithLifetime & { version: 0 };

export type SwapMessage = TransactionMessage &
  TransactionMessageWithFeePayer &
  TransactionMessageWithLifetime & { version: 0 };

/** What a rebuilt transaction carries. A missing price leaves the transaction without one. */
export type TransactionBudget = { computeUnits: number; loadedBytes: number; microLamports?: bigint };

/**
 * The compiled message of Jupiter's transaction. The wallet must be its fee payer and its only signer: a route with a
 * market maker as fee payer and co-signer (JupiterZ) is what Phantom blocks, and a swap that needs a second signature
 * cannot be signed by the wallet alone.
 */
export function readSwap(transactionBase64: string, taker: string): CompiledMessage {
  let compiled: ReturnType<ReturnType<typeof getCompiledTransactionMessageDecoder>["decode"]>;
  try {
    const { messageBytes } = getTransactionDecoder().decode(getBase64Encoder().encode(transactionBase64));
    compiled = getCompiledTransactionMessageDecoder().decode(messageBytes);
  } catch {
    throw new SwapRefusal(UNREADABLE);
  }
  if (compiled.version !== 0 || !("lifetimeToken" in compiled)) throw new SwapRefusal(NOT_VERSION_0);
  if (compiled.header.numSignerAccounts !== 1 || compiled.staticAccounts[0] !== taker) {
    throw new SwapRefusal(NOT_TAKER_ALONE);
  }
  return compiled as CompiledMessage;
}

/** The address lookup tables the message loads accounts from. */
export function lookupTablesOf(compiled: CompiledMessage): string[] {
  return (compiled.addressTableLookups ?? []).map((lookup) => lookup.lookupTableAddress);
}

export function decompileSwap(compiled: CompiledMessage, tables: AddressesByLookupTableAddress): SwapMessage {
  return decompileTransactionMessage(compiled, { addressesByLookupTableAddress: tables });
}

/** The accounts the swap writes to: the ones whose recent fees say what landing costs. */
export function writableAccounts(message: SwapMessage): string[] {
  const writable = message.instructions.flatMap((instruction) =>
    (instruction.accounts ?? []).filter((account) => isWritableRole(account.role)).map((account) => account.address),
  );
  return [...new Set<string>(writable)];
}

/**
 * The swap as wire bytes with these limits and this price in place of any compute budget the route carried: every such
 * instruction is removed first, and ours go in front as `[unit limit, loaded data limit, unit price]`, the order that
 * Phantom accepted in Angler Terminal. The other instructions are unchanged, and the message is compiled again with the
 * same lookup tables, so the version stays 0.
 */
export function withBudget(message: SwapMessage, tables: AddressesByLookupTableAddress, budget: TransactionBudget) {
  const rest = message.instructions.filter((instruction) => instruction.programAddress !== COMPUTE_BUDGET_PROGRAM);
  const added = pipe(
    { ...message, instructions: rest },
    (draft) => setTransactionMessageComputeUnitLimit(budget.computeUnits, draft),
    (draft) => setTransactionMessageLoadedAccountsDataSizeLimit(budget.loadedBytes, draft),
    (draft) => setTransactionMessageComputeUnitPrice(budget.microLamports, draft),
  );
  const ours = added.instructions.slice(rest.length);
  const rebuilt = compressTransactionMessageUsingAddressLookupTables(
    { ...added, instructions: [...ours, ...rest] },
    tables,
  );
  return getBase64EncodedWireTransaction(compileTransaction(rebuilt));
}

/** Refuses a transaction that leaves less than `marginBytes` of the packet free: the wallet adds instructions when it signs. */
export function ensureRoomForWallet(transactionBase64: string, marginBytes: number): void {
  if (getBase64Encoder().encode(transactionBase64).length > MAX_TRANSACTION_BYTES - marginBytes) {
    throw new SwapRefusal(TOO_LARGE);
  }
}
