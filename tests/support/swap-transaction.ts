import {
  AccountRole,
  type AddressesByLookupTableAddress,
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createTransactionMessage,
  decompileTransactionMessage,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  getTransactionMessageComputeUnitLimit,
  getTransactionMessageComputeUnitPrice,
  getTransactionMessageLoadedAccountsDataSizeLimit,
  pipe,
  setTransactionMessageComputeUnitLimit,
  setTransactionMessageComputeUnitPrice,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from "@solana/kit";
import { JUPITER_PROGRAM } from "@/tests/support/signed-transaction";
import { sampleAddress } from "@/tests/support/solana-samples";

export const LOOKUP_TABLE = sampleAddress(40);
const TABLE_ACCOUNTS = [sampleAddress(41), sampleAddress(42), sampleAddress(43)];
/** The lookup tables of the swaps built here, as the RPC would parse them. */
export const LOOKUP_TABLES: AddressesByLookupTableAddress = {
  [address(LOOKUP_TABLE)]: TABLE_ACCOUNTS.map((entry) => address(entry)),
};

/** The limit and the price Jupiter's own transaction carries, which ours replace. */
export const JUPITER_UNITS = 1_400_000;
export const JUPITER_PRICE = 1_234n;

const COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111";

type Built = {
  /** Who pays the fee and signs. The taker for a swap our wallet can sign. */
  feePayer: string;
  /** A second signer, as a market maker is on a JupiterZ route. */
  coSigner?: string;
  /** More compute budget instructions after the swap, as a route may carry: a second unit limit and a heap frame request. */
  extraBudget?: boolean;
};

/**
 * A v0 swap as Jupiter builds it: a compute limit and a price, then one swap instruction that touches the payer and
 * three accounts of an address lookup table. Nobody signed it.
 */
export function jupiterTransaction({ feePayer, coSigner, extraBudget }: Built): string {
  const accounts = [
    { address: address(feePayer), role: AccountRole.WRITABLE_SIGNER },
    ...(coSigner ? [{ address: address(coSigner), role: AccountRole.READONLY_SIGNER }] : []),
    { address: address(TABLE_ACCOUNTS[0] ?? ""), role: AccountRole.WRITABLE },
    { address: address(TABLE_ACCOUNTS[1] ?? ""), role: AccountRole.READONLY },
    { address: address(TABLE_ACCOUNTS[2] ?? ""), role: AccountRole.WRITABLE },
    { address: address(sampleAddress(44)), role: AccountRole.WRITABLE },
  ];
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (draft) => setTransactionMessageFeePayer(address(feePayer), draft),
    (draft) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: blockhash(sampleAddress(10)), lastValidBlockHeight: 1n },
        draft,
      ),
    (draft) => setTransactionMessageComputeUnitLimit(JUPITER_UNITS, draft),
    (draft) => setTransactionMessageComputeUnitPrice(JUPITER_PRICE, draft),
    (draft) =>
      appendTransactionMessageInstructions(
        [
          { programAddress: address(JUPITER_PROGRAM), accounts, data: new Uint8Array([9, 8, 7]) },
          ...(extraBudget
            ? [
                { programAddress: address(COMPUTE_BUDGET), data: new Uint8Array([2, 1, 0, 0, 0]) },
                { programAddress: address(COMPUTE_BUDGET), data: new Uint8Array([1, 0, 0, 4, 0]) },
              ]
            : []),
        ],
        draft,
      ),
    (draft) => compressTransactionMessageUsingAddressLookupTables(draft, LOOKUP_TABLES),
  );
  return getBase64EncodedWireTransaction(compileTransaction(message));
}

/** What a transaction carries, read with Kit and not with the code under test. */
export function readBack(transactionBase64: string) {
  const { messageBytes } = getTransactionDecoder().decode(getBase64Encoder().encode(transactionBase64));
  const compiled = getCompiledTransactionMessageDecoder().decode(messageBytes);
  if (compiled.version !== 0 || !("lifetimeToken" in compiled)) throw new Error("A version 0 swap was expected.");
  const message = decompileTransactionMessage(compiled, { addressesByLookupTableAddress: LOOKUP_TABLES });
  const swaps = message.instructions.filter((instruction) => instruction.programAddress === JUPITER_PROGRAM);
  return {
    version: compiled.version,
    computeUnits: getTransactionMessageComputeUnitLimit(message),
    loadedBytes: getTransactionMessageLoadedAccountsDataSizeLimit(message),
    microLamports: getTransactionMessageComputeUnitPrice(message),
    /** The instructions in order: `budget:<kind byte>` (2 unit limit, 3 unit price, 4 loaded data limit, 1 heap frame) or `swap`. */
    order: message.instructions.map((instruction) =>
      instruction.programAddress === COMPUTE_BUDGET ? `budget:${instruction.data?.[0]}` : "swap",
    ),
    swaps: swaps.map((swap) => ({
      data: Array.from(swap.data ?? []),
      accounts: (swap.accounts ?? []).map((account) => `${account.address}:${account.role}`),
    })),
    lookupTables: compiled.addressTableLookups?.length ?? 0,
  };
}
