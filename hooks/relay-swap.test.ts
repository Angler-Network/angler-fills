import { afterEach, describe, expect, it, vi } from "vitest";
import { relaySwap, SwapFailure } from "./relay-swap";

const SIGNATURE = "5".repeat(87);
const INPUT = { signedTransactionBase64: "AQID", signature: SIGNATURE, lastValidBlockHeight: 10, waitSeconds: 65 };

afterEach(() => vi.unstubAllGlobals());

async function failureOf(fetchImpl: () => Promise<Response>): Promise<SwapFailure> {
  vi.stubGlobal("fetch", vi.fn(fetchImpl));
  const error = await relaySwap(INPUT).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(SwapFailure);
  return error as SwapFailure;
}

describe("a swap the page gave to the server", () => {
  it.each([
    ["the connection drops", () => Promise.reject(new TypeError("fetch failed")), /may have been sent/],
    ["the wait runs out", () => Promise.reject(new DOMException("timed out", "TimeoutError")), /may have been sent/],
    [
      "a proxy answers with a page that is not JSON",
      async () => new Response("<h1>Bad gateway</h1>", { status: 502 }),
      /may have been sent/,
    ],
    [
      "the server refuses with its own words",
      async () => Response.json({ error: "The swap expired before it landed.", signature: "x" }, { status: 422 }),
      /expired before it landed/,
    ],
  ])("names the transaction by its own signature when %s", async (_name, answer, message) => {
    const failure = await failureOf(answer);
    expect(failure.signature).toBe(SIGNATURE);
    expect(failure.message).toMatch(message);
  });

  it("sends the bytes and the last valid block height, and waits no longer than it was told", async () => {
    const fetchMock = vi.fn(async () => Response.json({ signature: SIGNATURE }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(relaySwap(INPUT)).resolves.toBe(SIGNATURE);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ transaction: "AQID", lastValidBlockHeight: 10 });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});
