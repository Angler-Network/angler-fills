import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppConfig, parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { BalanceUnavailableError, readBalance } from "./balance";

const config: AppConfig = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const OWNER = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

const answer = (result: unknown) => () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
const account = (amount: string) => ({ account: { data: { parsed: { info: { tokenAmount: { amount } } } } } });
const rateLimited = () => new Response("{}", { status: 429 });

function rpcAnswers(...answers: (() => Response)[]) {
  let call = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => (answers[Math.min(call++, answers.length - 1)] as () => Response)()),
  );
}

const sentMethods = () => vi.mocked(fetch).mock.calls.map(([, init]) => JSON.parse(String(init?.body)).method);

afterEach(() => vi.unstubAllGlobals());

describe("readBalance", () => {
  it("reads the lamports of SOL with getBalance", async () => {
    rpcAnswers(answer({ context: { slot: 1 }, value: 20_000_000 }));
    await expect(readBalance(OWNER, config.solMint, config)).resolves.toBe("20000000");
    expect(sentMethods()).toEqual(["getBalance"]);
  });

  it("adds up every token account of the wallet for the mint, exactly", async () => {
    rpcAnswers(answer({ value: [account("9007199254740993"), account("7")] }));
    await expect(readBalance(OWNER, USDC, config)).resolves.toBe("9007199254741000");
    expect(sentMethods()).toEqual(["getTokenAccountsByOwner"]);
  });

  it("holds nothing of a token the wallet has no account for", async () => {
    rpcAnswers(answer({ value: [] }));
    await expect(readBalance(OWNER, USDC, config)).resolves.toBe("0");
  });

  it("retries a rate limit and gives up after the configured retries, without the RPC's text", async () => {
    rpcAnswers(rateLimited, answer({ value: 5 }));
    await expect(readBalance(OWNER, config.solMint, config)).resolves.toBe("5");
    expect(fetch).toHaveBeenCalledTimes(2);

    rpcAnswers(rateLimited);
    await expect(readBalance(OWNER, config.solMint, config)).rejects.toBeInstanceOf(BalanceUnavailableError);
    expect(fetch).toHaveBeenCalledTimes(1 + config.solanaRpc.retries);
  });

  it("does not try a call the RPC refused with an error code again", async () => {
    rpcAnswers(() => new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32602, message: "bad" } })));
    await expect(readBalance(OWNER, USDC, config)).rejects.toBeInstanceOf(BalanceUnavailableError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
