import { jsonResponse, type UpstreamHandler } from "./fake-upstream";

export type RpcAnswer = { result: unknown } | { error: { code: number; message: string; data?: unknown } };

/** The Solana RPC by method. A method nobody faked answers `method not found`, as a real node would. */
export function fakeRpc(methods: Record<string, (params: unknown[]) => RpcAnswer>): UpstreamHandler {
  return ({ body }) => {
    const request: { method: string; params: unknown[] } = JSON.parse(body ?? "{}");
    const answer = methods[request.method]?.(request.params) ?? {
      error: { code: -32601, message: "Method not found" },
    };
    return jsonResponse({ jsonrpc: "2.0", id: 1, ...answer });
  };
}

/** What a simulation answers: `err` null is a swap that runs. */
export function simulation(
  err: unknown,
  logs: string[] | null = null,
  measured: { unitsConsumed?: number; loadedAccountsDataSize?: number } = {
    unitsConsumed: 120_000,
    loadedAccountsDataSize: 500_000,
  },
): RpcAnswer {
  return { result: { context: { slot: 1 }, value: { err, logs, ...measured } } };
}

/** The answer for a mint without the scaled UI extension: what most tokens are. */
export const PLAIN_MINT_ANSWER: RpcAnswer = {
  result: {
    context: { slot: 1 },
    value: {
      lamports: 1,
      owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      executable: false,
      rentEpoch: 0,
      space: 82,
      data: { program: "spl-token", space: 82, parsed: { type: "mint", info: { decimals: 6 } } },
    },
  },
};

/** The RPC of a route that reads mints and nothing else. */
export const plainMintRpc: UpstreamHandler = fakeRpc({ getAccountInfo: () => PLAIN_MINT_ANSWER });
