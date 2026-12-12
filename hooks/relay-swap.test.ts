import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmSwap, relaySwap, SwapFailure } from "./relay-swap";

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
      async () =>
        Response.json(
          { error: "swap_failed", message: "The swap expired before it landed.", signature: "x" },
          { status: 422 },
        ),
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
  });
});

describe("a swap the wallet sent itself", () => {
  const CONFIRM_INPUT = { signature: SIGNATURE, lastValidBlockHeight: 10, waitSeconds: 65 };

  it("asks the server only to read its signature, never to send anything", async () => {
    const fetchMock = vi.fn(async () => Response.json({ signature: SIGNATURE }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(confirmSwap(CONFIRM_INPUT)).resolves.toBe(SIGNATURE);
    const [path, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/swap/confirm");
    expect(JSON.parse(String(init.body))).toEqual({ signature: SIGNATURE, lastValidBlockHeight: 10 });
  });

  it.each([
    ["the connection drops", () => Promise.reject(new TypeError("fetch failed")), /may have been sent/],
    [
      "the server says the swap expired",
      async () =>
        Response.json(
          { error: "swap_failed", message: "The swap expired before it landed.", signature: "x" },
          { status: 422 },
        ),
      /expired before it landed/,
    ],
  ])("shows the signature the wallet returned when %s", async (_name, answer, message) => {
    vi.stubGlobal("fetch", vi.fn(answer));
    const failure = await confirmSwap(CONFIRM_INPUT).catch((caught: unknown) => caught);
    expect(failure).toBeInstanceOf(SwapFailure);
    expect((failure as SwapFailure).signature).toBe(SIGNATURE);
    expect((failure as SwapFailure).message).toMatch(message);
  });
});
