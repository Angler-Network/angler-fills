import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";
import { getMintInfo } from "@/lib/solana/mint";
import { swap, TOKEN_A, TOKEN_B, USDC } from "../test-helpers";
import { readScaledMints } from "./scaled-mints";

vi.mock("@/lib/solana/mint", () => ({ getMintInfo: vi.fn() }));

const live = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const SCALED = {
  multiplier: "8",
  newMultiplier: "8",
  newMultiplierEffectiveTimestamp: 0,
  readAt: "2026-12-08T16:00:00.000Z",
};
const QUOTE = live.quoteAssetAddresses[0] ?? USDC;
const swaps = [swap({ sold: { address: TOKEN_A, amount: "1" }, bought: { address: QUOTE, amount: "100" } })];
const mint = vi.mocked(getMintInfo);
const budget = () => ({ deadlineMs: Infinity, exhausted: false });

beforeEach(() => mint.mockReset());

describe("readScaledMints", () => {
  it("reads each traded token once and leaves out the quote assets", async () => {
    mint.mockResolvedValue({ decimals: 6, scaledUi: SCALED });
    const found = await readScaledMints(
      [...swaps, swap({ sold: { address: TOKEN_A, amount: "2" }, bought: { address: TOKEN_B, amount: "1" } })],
      live,
      budget(),
      0,
    );
    expect(mint.mock.calls.map(([address]) => address).sort()).toEqual([TOKEN_A, TOKEN_B].sort());
    expect([...found.scaled.keys()].sort()).toEqual([TOKEN_A, TOKEN_B].sort());
  });

  it("tries a failed read once more, and uses the second answer", async () => {
    mint.mockRejectedValueOnce(new Error("429")).mockResolvedValueOnce({ decimals: 6, scaledUi: SCALED });
    const found = await readScaledMints(swaps, live, budget(), 0);
    expect(mint).toHaveBeenCalledTimes(2);
    expect(found.scaled.has(TOKEN_A)).toBe(true);
    expect(found.notRead.size).toBe(0);
  });

  it("lists a mint that fails twice as not read, never silently as plain", async () => {
    mint.mockRejectedValueOnce(new Error("down")).mockRejectedValueOnce(new Error("down"));
    const found = await readScaledMints(swaps, live, budget(), 0);
    expect(mint).toHaveBeenCalledTimes(2);
    expect([...found.notRead]).toEqual([TOKEN_A]);
    expect(found.scaled.size).toBe(0);
  });

  it("makes no call once the report's budget is spent, and lists the mints as not read", async () => {
    const spent = { deadlineMs: Infinity, exhausted: true };
    const found = await readScaledMints(swaps, live, spent, 0);
    expect(mint).not.toHaveBeenCalled();
    expect([...found.notRead]).toEqual([TOKEN_A]);
  });

  it("spends the budget when a mint cannot be read, so the next mints are not tried", async () => {
    mint.mockRejectedValueOnce(new Error("429")).mockRejectedValueOnce(new Error("429"));
    const shared = budget();
    const two = [
      swap({ sold: { address: TOKEN_A, amount: "1" }, bought: { address: QUOTE, amount: "100" } }),
      swap({ sold: { address: TOKEN_B, amount: "1" }, bought: { address: QUOTE, amount: "100" } }),
    ];
    const found = await readScaledMints(two, { ...live, report: { ...live.report, concurrency: 1 } }, shared, 0);
    expect(mint).toHaveBeenCalledTimes(2);
    expect([...found.notRead].sort()).toEqual([TOKEN_A, TOKEN_B].sort());
    expect(shared.exhausted).toBe(true);
  });

  it("is a token without the extension, not a failure, when the mint has none", async () => {
    mint.mockResolvedValue({ decimals: 6, scaledUi: null });
    const found = await readScaledMints(swaps, live, budget(), 0);
    expect(found.notRead.size).toBe(0);
    expect(found.scaled.size).toBe(0);
  });
});
