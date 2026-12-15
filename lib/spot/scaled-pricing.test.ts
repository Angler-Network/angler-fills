import { beforeEach, describe, expect, it, vi } from "vitest";
import quoteExample from "@/tests/support/jupiter-quote.example.json";
import { parseConfig } from "@/lib/config/config";
import { fetchQuote } from "@/lib/jupiter/client";
import { getMintInfo } from "@/lib/solana/mint";
import { reportEnv } from "@/tests/support/report-env";

vi.mock("@/lib/solana/mint", async (original) => ({
  ...(await original<typeof import("@/lib/solana/mint")>()),
  getMintInfo: vi.fn(),
}));
vi.mock("@/lib/jupiter/client", () => ({ fetchQuote: vi.fn() }));

const live = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const { cacheSeconds, failureCacheSeconds } = live.scaledUi;
const MINT = "SNDKbwMUQvZhnLnxLduradgLHG5KrPuKwpnrkkGRhfH";
const scaledUi = {
  multiplier: "8",
  newMultiplier: "8",
  newMultiplierEffectiveTimestamp: 0,
  readAt: "2026-12-08T16:00:00.000Z",
};
const mint = vi.mocked(getMintInfo);
const quote = vi.mocked(fetchQuote);
const START = new Date("2026-12-08T16:00:00.000Z");

/** The cache lives in the module: each test reads a fresh copy. */
async function load() {
  vi.resetModules();
  return (await import("./scaled-pricing")).readScaledPricing;
}

beforeEach(() => {
  mint.mockReset();
  quote.mockReset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START);
});

describe("readScaledPricing", () => {
  it("keeps a good read for the cache time and reads again after it", async () => {
    const read = await load();
    mint.mockResolvedValue({ decimals: 6, scaledUi });
    quote.mockResolvedValue({ ...quoteExample, outAmount: "14285714" });
    const first = await read(MINT, live);
    expect(Number(first?.rawPriceUsd)).toBeCloseTo(0.7, 3);
    await read(MINT, live);
    expect(mint).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date(START.getTime() + (cacheSeconds + 1) * 1000));
    await read(MINT, live);
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it("keeps a failed mint read only for the failure time, so a dead RPC is not tried on every request", async () => {
    const read = await load();
    mint.mockRejectedValueOnce(new Error("rpc down")).mockResolvedValue({ decimals: 6, scaledUi: null });
    await expect(read(MINT, live)).resolves.toBeNull();
    await expect(read(MINT, live)).resolves.toBeNull();
    expect(mint).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date(START.getTime() + (failureCacheSeconds + 1) * 1000));
    await expect(read(MINT, live)).resolves.toBeNull();
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it("says a scaled mint has no anchor when the quote fails, and reads the quote again after the failure time", async () => {
    const read = await load();
    mint.mockResolvedValue({ decimals: 6, scaledUi });
    quote
      .mockRejectedValueOnce(new Error("jupiter down"))
      .mockResolvedValue({ ...quoteExample, outAmount: "14285714" });
    await expect(read(MINT, live)).resolves.toEqual({ scaledUi, rawPriceUsd: null });
    await expect(read(MINT, live)).resolves.toEqual({ scaledUi, rawPriceUsd: null });
    expect(quote).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date(START.getTime() + (failureCacheSeconds + 1) * 1000));
    expect((await read(MINT, live))?.rawPriceUsd).not.toBeNull();
    expect(quote).toHaveBeenCalledTimes(2);
  });

  it("asks for no quote when the multiplier is 1, and reads nothing for a quote asset", async () => {
    const read = await load();
    mint.mockResolvedValue({ decimals: 6, scaledUi: { ...scaledUi, multiplier: "1", newMultiplier: "1" } });
    await expect(read(MINT, live)).resolves.toEqual({
      scaledUi: { ...scaledUi, multiplier: "1", newMultiplier: "1" },
      rawPriceUsd: null,
    });
    expect(quote).not.toHaveBeenCalled();
    await expect(read(live.quoteAssetAddresses[0] ?? "", live)).resolves.toBeNull();
    expect(mint).toHaveBeenCalledTimes(1);
  });
});
