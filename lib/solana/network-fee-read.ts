/**
 * What reading the fee of one transaction gave. `rpc_limited` is a read the RPC rate limited or did not answer in
 * time on every try: the fee exists, this app could not read it, and a later report may.
 */
export type NetworkFeeRead = { status: "read"; lamports: string } | { status: "not_read" } | { status: "rpc_limited" };
