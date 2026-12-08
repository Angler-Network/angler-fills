/** The swap send settings of a test environment. Every value is fake and matches `.env.example`. */
export const swapEnv = {
  SOLANA_COMMITMENT: "confirmed",
  JUPITER_PRIORITY_LEVEL: "high",
  JUPITER_PRIORITY_MAX_LAMPORTS: "100000",
  SWAP_CONFIRM_TIMEOUT_SECONDS: "60",
  SWAP_CONFIRM_POLL_MS: "1000",
  SWAP_ALLOWED_PROGRAMS: [
    "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
    "ComputeBudget111111111111111111111111111111",
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
    "11111111111111111111111111111111",
    "L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95",
  ].join(","),
};
