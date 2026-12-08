import { describe, expect, it, vi } from "vitest";
import type { WalletTradesPage } from "@/lib/coingecko/wallet-trades";
import { readWalletTrades } from "./read-trades";
import { walletTrade } from "./test-fixtures";

function pages(...list: WalletTradesPage[]) {
  return vi.fn(async (cursor: string | undefined) => {
    const index = cursor === undefined ? 0 : Number(cursor);
    return list[index] ?? { trades: [], nextCursor: null };
  });
}

const trade = (id: string, anomalous = false) => walletTrade({ id, isAnomalous: anomalous });

describe("readWalletTrades", () => {
  it("follows the cursor to the last page and counts the anomalous trades it leaves out", async () => {
    const fetchPage = pages(
      { trades: [trade("a"), trade("b", true)], nextCursor: "1" },
      { trades: [trade("c")], nextCursor: null },
    );
    const read = await readWalletTrades(fetchPage, 100);
    expect(fetchPage.mock.calls.map(([cursor]) => cursor)).toEqual([undefined, "1"]);
    expect(read.trades.map((t) => t.id)).toEqual(["a", "c"]);
    expect(read).toMatchObject({ tradesRead: 3, excludedAnomalous: 1, truncated: false });
  });

  it("stops at the limit, cuts the surplus and says the report is truncated", async () => {
    const fetchPage = pages(
      { trades: [trade("a"), trade("b")], nextCursor: "1" },
      { trades: [trade("c"), trade("d")], nextCursor: "2" },
      { trades: [trade("e")], nextCursor: null },
    );
    const read = await readWalletTrades(fetchPage, 3);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(read.trades.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(read).toMatchObject({ tradesRead: 3, truncated: true });
  });

  it("is not truncated when the last page ends exactly at the limit", async () => {
    const read = await readWalletTrades(pages({ trades: [trade("a"), trade("b")], nextCursor: null }), 2);
    expect(read.truncated).toBe(false);
  });

  it("stops when the API repeats a cursor", async () => {
    const fetchPage = vi.fn(async () => ({ trades: [trade("a")], nextCursor: "same" }));
    const read = await readWalletTrades(fetchPage, 100);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(read.tradesRead).toBe(2);
  });

  it("returns an empty read for a wallet without trades", async () => {
    const read = await readWalletTrades(pages({ trades: [], nextCursor: null }), 100);
    expect(read).toEqual({ trades: [], tradesRead: 0, excludedAnomalous: 0, truncated: false });
  });
});
