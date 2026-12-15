import { z } from "zod";
import { addressList } from "@/lib/config/address-list";
import { nonNegativeInt, positiveInt, positiveIntMax } from "@/lib/config/env-parsers";

/** A blockhash lives about 90 seconds: waiting longer for a signature than that only hides an expired transaction. */
const MAX_CONFIRM_SECONDS = 90;
/** The browser waits this long after the server's own limit before it gives up on an answer. */
const CLIENT_WAIT_MARGIN_SECONDS = 5;
const MAX_PERCENT = 100;

export const swapEnvShape = {
  SWAP_QUOTE_MAX_AGE_SECONDS: positiveInt,
  SWAP_COST_MEDIUM_BPS: positiveInt,
  SWAP_COST_HIGH_BPS: positiveInt,
  SWAP_SOL_RESERVE_LAMPORTS: nonNegativeInt,
  SOLANA_COMMITMENT: z.enum(["confirmed", "finalized"]),
  SWAP_COMPUTE_MARGIN_PERCENT: nonNegativeInt,
  SWAP_COMPUTE_MARGIN_UNITS: nonNegativeInt,
  SWAP_COMPUTE_MIN_UNITS: positiveInt,
  SWAP_LOADED_MARGIN_PERCENT: nonNegativeInt,
  SWAP_LOADED_MARGIN_BYTES: nonNegativeInt,
  SWAP_LOADED_MIN_BYTES: positiveInt,
  SWAP_PRIORITY_PERCENTILE: positiveIntMax(MAX_PERCENT),
  SWAP_PRIORITY_MIN_MICROLAMPORTS: positiveInt,
  SWAP_PRIORITY_MAX_LAMPORTS: positiveInt,
  SWAP_TRANSACTION_SIZE_MARGIN_BYTES: nonNegativeInt,
  SWAP_CONFIRM_MAX_BLOCKS_AHEAD: positiveInt,
  SWAP_CONFIRM_TIMEOUT_SECONDS: positiveIntMax(MAX_CONFIRM_SECONDS),
  SWAP_CONFIRM_POLL_MS: positiveInt,
  SWAP_ALLOWED_PROGRAMS: addressList,
};

/**
 * The limits a swap transaction goes out with. They are sized from its simulation with room for the instructions the
 * wallet adds when it signs (Phantom's guard instructions load accounts and use units), and the wallet shows them.
 */
export type SwapBudgetSettings = {
  /** Compute unit limit: the simulated units plus `marginPercent` plus `marginUnits`, at least `minUnits`. */
  computeUnits: { marginPercent: number; marginUnits: number; minUnits: number };
  /** Loaded account data limit: the simulated bytes plus `marginPercent` plus `marginBytes`, at least `minBytes`. */
  loadedBytes: { marginPercent: number; marginBytes: number; minBytes: number };
  /** Compute unit price: the `percentile` of the recent fees on the writable accounts, at least `minMicroLamports`, and never more than `maxLamports` over the whole limit. */
  priority: { percentile: number; minMicroLamports: number; maxLamports: number };
  /** Bytes a transaction must leave free of the 1232 a packet holds, for the instructions the wallet adds when it signs. */
  sizeMarginBytes: number;
};

export type SwapSettings = {
  /** A loaded quote cannot be signed after this age. */
  quoteMaxAgeSeconds: number;
  /** The cost of a swap in bps is LOW below `mediumBps`, MEDIUM up to `highBps` and HIGH above it. */
  costLevels: { mediumBps: number; highBps: number };
  /** Lamports the card keeps in the wallet when it sells SOL, for the network fee and the rent of the account of the token it buys. Max stops there. */
  solReserveLamports: number;
  /** The level a sent swap must reach to count as confirmed. The preflight and the simulation always run at `confirmed`. */
  commitment: "confirmed" | "finalized";
  budget: SwapBudgetSettings;
  /** After our server sends a signed swap: how long it waits for the commitment, how often it asks the RPC, and how long the browser waits for the answer, and how many blocks past the current height a swap to confirm may claim to be valid for. */
  confirm: { timeoutSeconds: number; pollMs: number; clientWaitSeconds: number; maxBlocksAhead: number };
  /** The programs a transaction may call at its top level for the server to send it. */
  allowedPrograms: string[];
};

export function swapSettings(e: z.output<z.ZodObject<typeof swapEnvShape>>): SwapSettings {
  return {
    quoteMaxAgeSeconds: e.SWAP_QUOTE_MAX_AGE_SECONDS,
    costLevels: { mediumBps: e.SWAP_COST_MEDIUM_BPS, highBps: e.SWAP_COST_HIGH_BPS },
    solReserveLamports: e.SWAP_SOL_RESERVE_LAMPORTS,
    commitment: e.SOLANA_COMMITMENT,
    budget: {
      computeUnits: {
        marginPercent: e.SWAP_COMPUTE_MARGIN_PERCENT,
        marginUnits: e.SWAP_COMPUTE_MARGIN_UNITS,
        minUnits: e.SWAP_COMPUTE_MIN_UNITS,
      },
      loadedBytes: {
        marginPercent: e.SWAP_LOADED_MARGIN_PERCENT,
        marginBytes: e.SWAP_LOADED_MARGIN_BYTES,
        minBytes: e.SWAP_LOADED_MIN_BYTES,
      },
      priority: {
        percentile: e.SWAP_PRIORITY_PERCENTILE,
        minMicroLamports: e.SWAP_PRIORITY_MIN_MICROLAMPORTS,
        maxLamports: e.SWAP_PRIORITY_MAX_LAMPORTS,
      },
      sizeMarginBytes: e.SWAP_TRANSACTION_SIZE_MARGIN_BYTES,
    },
    confirm: {
      timeoutSeconds: e.SWAP_CONFIRM_TIMEOUT_SECONDS,
      pollMs: e.SWAP_CONFIRM_POLL_MS,
      clientWaitSeconds: e.SWAP_CONFIRM_TIMEOUT_SECONDS + CLIENT_WAIT_MARGIN_SECONDS,
      maxBlocksAhead: e.SWAP_CONFIRM_MAX_BLOCKS_AHEAD,
    },
    allowedPrograms: e.SWAP_ALLOWED_PROGRAMS,
  };
}
