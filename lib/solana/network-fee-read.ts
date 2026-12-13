import type { TransactionFacts } from "./transaction-facts";

/** What a transaction changed for one owner of one mint, in base units: negative when the owner paid. */
export type TokenChange = { owner: string; mint: string; units: bigint; decimals: number };

/**
 * What reading one transaction gave. `read` holds its fee and what it changed in token balances (empty when the
 * balances could not be read: the fee is still good). `rpc_limited` is a read the RPC rate limited or did not answer in
 * time on every try: the fee exists, this app could not read it, and a later report may.
 */
export type NetworkFeeRead =
  | {
      status: "read";
      lamports: string;
      tokenChanges: TokenChange[];
      /** Signatures of the transaction (`transaction.signatures`), for the base fee. Null when the answer has none. */
      signatureCount: number | null;
      /** Its signers, block time and SOL changes; absent when the answer does not hold them (the fee is still good). */
      facts?: TransactionFacts;
      /** Epoch ms the RPC answered. Kept with a fee that is served from the fee cache, so it can be older than the report. Absent for a fixture. */
      readAt?: number;
    }
  | { status: "not_read" }
  | { status: "rpc_limited" };
