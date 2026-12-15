import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { getMintInfo, NotAMintError } from "@/lib/solana/mint";
import { readScaledMints } from "./scaled-mints";

vi.mock("@/lib/solana/mint", async (original) => ({
  ...(await original<typeof import("@/lib/solana/mint")>()),
  getMintInfo: vi.fn(),
}));

const live = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const TRIES = 1 + live.solanaRpc.retries;
const SCALED = {
  multiplier: "8",
  newMultiplier: "8",
  newMultiplierEffectiveTimestamp: 0,
  readAt: "2026-12-08T16:00:00.000Z",
};
const QUOTE = live.quoteAssetAddresses[0] ?? "";
const mint = vi.mocked(getMintInfo);
const budget = () => ({ deadlineMs: Date.now() + 60_000, exhausted: false });

// The mint cache is per process and keyed by mint: each test reads its own mints.
let seed = 100;
const nextMint = () => sampleAddress(++seed);

beforeEach(() => mint.mockReset());

describe("readScaledMints", () => {
  it("reads each traded token once and leaves out the quote assets", async () => {
    const [a, b] = [nextMint(), nextMint()] as [string, string];
    mint.mockResolvedValue({ decimals: 6, scaledUi: SCALED });
    const found = await readScaledMints([a, QUOTE, b, a, QUOTE], live, budget());
    expect(mint.mock.calls.map(([address]) => address).sort()).toEqual([a, b].sort());
    expect([...found.scaled.keys()].sort()).toEqual([a, b].sort());
  });

  it("tries a failed read again, and uses the answer of the next try", async () => {
    const token = nextMint();
    mint.mockRejectedValueOnce(new Error("429")).mockResolvedValueOnce({ decimals: 6, scaledUi: SCALED });
    const found = await readScaledMints([token], live, budget());
    expect(mint).toHaveBeenCalledTimes(2);
    expect(found.scaled.has(token)).toBe(true);
    expect(found.notRead.size).toBe(0);
  });

  it.each([
    ["fails on every try", new Error("down"), TRIES],
    ["is no mint", new NotAMintError(), 1],
  ])("lists a mint that %s as not read, never silently as plain", async (_name, failure, calls) => {
    const [token, other] = [nextMint(), nextMint()] as [string, string];
    mint.mockImplementation(async (address) => {
      if (address === token) throw failure;
      return { decimals: 6, scaledUi: null };
    });
    const found = await readScaledMints([token], live, budget());
    expect(mint).toHaveBeenCalledTimes(calls);
    expect([...found.notRead]).toEqual([token]);
    expect(found.scaled.size).toBe(0);
    expect((await readScaledMints([other], live, budget())).notRead.size).toBe(0);
  });

  it("makes no call once the report's budget is spent, and lists the mints as not read", async () => {
    const token = nextMint();
    const found = await readScaledMints([token], live, { deadlineMs: Date.now() - 1, exhausted: false });
    expect(mint).not.toHaveBeenCalled();
    expect([...found.notRead]).toEqual([token]);
  });

  it("goes on with the next mint after one that could not be read", async () => {
    const [bad, good] = [nextMint(), nextMint()] as [string, string];
    mint.mockImplementation(async (address) => {
      if (address === bad) throw new Error("429");
      return { decimals: 6, scaledUi: SCALED };
    });
    const found = await readScaledMints(
      [bad, good],
      { ...live, solanaRpc: { ...live.solanaRpc, concurrency: 1 } },
      budget(),
    );
    expect([...found.notRead]).toEqual([bad]);
    expect([...found.scaled.keys()]).toEqual([good]);
  });

  it("is a token without the extension, not a failure, when the mint has none", async () => {
    mint.mockResolvedValue({ decimals: 6, scaledUi: null });
    const found = await readScaledMints([nextMint()], live, budget());
    expect(found.notRead.size).toBe(0);
    expect(found.scaled.size).toBe(0);
  });

  it("keeps a mint it read for the next report, and reads a mint it could not read again", async () => {
    const [kept, missed] = [nextMint(), nextMint()] as [string, string];
    mint.mockImplementation(async (address) => {
      if (address === missed) throw new Error("429");
      return { decimals: 6, scaledUi: SCALED };
    });
    await readScaledMints([kept, missed], live, budget());
    mint.mockReset();
    mint.mockResolvedValue({ decimals: 6, scaledUi: SCALED });
    const second = await readScaledMints([kept, missed], live, budget());
    expect(mint.mock.calls.map(([address]) => address)).toEqual([missed]);
    expect(second.notRead.size).toBe(0);
    expect([...second.scaled.keys()].sort()).toEqual([kept, missed].sort());
  });

  it("reads nothing in demo mode", async () => {
    const found = await readScaledMints([nextMint()], parseConfig(reportEnv), budget());
    expect(mint).not.toHaveBeenCalled();
    expect(found.notRead.size + found.scaled.size).toBe(0);
  });
});
