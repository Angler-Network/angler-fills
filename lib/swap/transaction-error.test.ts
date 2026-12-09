import { describe, expect, it } from "vitest";
import { describeTransactionError, type TransactionError } from "./transaction-error";

const TOKEN_FAILED = [
  "Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA invoke [1]",
  "Program log: Error: insufficient funds",
  "Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA failed: custom program error: 0x1",
];

const CASES: [string, TransactionError, string[] | null, RegExp][] = [
  [
    "a wallet with some SOL, less than the fee",
    "InsufficientFundsForFee",
    null,
    /does not hold enough SOL to pay the network fee/,
  ],
  ["a wallet that does not exist on chain", "AccountNotFound", null, /has no SOL to pay the network fee/],
  [
    "an unfunded fee payer, as the preflight names it",
    "InvalidAccountForFee",
    null,
    /has no SOL to pay the network fee\./,
  ],
  ["an expired blockhash", "BlockhashNotFound", null, /expired .* new quote/],
  [
    "too little of the token sold",
    { InstructionError: [3, { Custom: 1 }] },
    TOKEN_FAILED,
    /not hold enough of the token you are selling/,
  ],
  [
    "not enough SOL to wrap",
    { InstructionError: [2, { Custom: 1 }] },
    ["Program 11111111111111111111111111111111 invoke [1]", "Transfer: insufficient lamports 5, need 1000"],
    /not hold enough SOL for this swap/,
  ],
  [
    "a price that moved past the slippage limit",
    { InstructionError: [5, { Custom: 6001 }] },
    [
      "Program log: Error Message: Slippage tolerance exceeded.",
      "Program JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4 failed: custom program error: 0x1771",
    ],
    /moved past your slippage limit/,
  ],
  [
    "a program error with no known meaning",
    { InstructionError: [1, { Custom: 4242 }] },
    ["Program Abc failed: custom program error: 0x1092"],
    /would reject this swap: Abc failed: custom program error: 0x1092\./,
  ],
  [
    "a pool of the route that fails with code 6001 and Jupiter passing it on",
    { InstructionError: [4, { Custom: 6001 }] },
    [
      "Program JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4 invoke [1]",
      "Program PoolProg1111111111111111111111111111111111 invoke [2]",
      "Program PoolProg1111111111111111111111111111111111 failed: custom program error: 0x1771",
      "Program JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4 failed: custom program error: 0x1771",
    ],
    /would reject this swap: PoolProg1111111111111111111111111111111111 failed: custom program error: 0x1771\./,
  ],
];

describe("a failed swap in plain words", () => {
  it.each(CASES)("says what %s means", (_name, error, logs, expected) => {
    expect(describeTransactionError(error, logs)).toMatch(expected);
  });
});
