/**
 * The highest transaction version our `getTransaction` calls accept. The RPC refuses to return a transaction of a
 * newer version, and swaps are now sent as version 1, so a lower value hides their fee.
 */
export const MAX_SUPPORTED_TRANSACTION_VERSION = 1;
