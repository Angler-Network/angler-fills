import { describe, expect, it } from "vitest";
import { pageSwapRows } from "./paging";

const rows = [
  ...Array.from({ length: 5 }, (_, i) => ({ status: "priced", id: `p${i}` })),
  { status: "no_market_price", id: "n1" },
  { status: "unreliable_market_price", id: "u1" },
  { status: "invalid_amount", id: "i1" },
];

describe("pageSwapRows", () => {
  it.each([
    ["2 of 5 priced, all 3 of the others", 2, 20, ["p0", "p1", "n1", "u1", "i1"], 3, 0, 2],
    ["every priced row, 2 of the 3 others", 20, 2, ["p0", "p1", "p2", "p3", "p4", "n1", "u1"], 0, 1, 5],
    ["none shown of either group", 0, 0, [], 5, 3, 0],
  ])(
    "with %s, each group has its own cut and count",
    (_name, shown, shownUnpriced, ids, hidden, hiddenUnpriced, from) => {
      const page = pageSwapRows(rows, shown, shownUnpriced);
      expect(page.visible.map((row) => row.id)).toEqual(ids);
      expect(page.hidden).toBe(hidden);
      expect(page.hiddenUnpriced).toBe(hiddenUnpriced);
      expect(page.unpricedFrom).toBe(from);
      expect(page.unpricedCount).toBe(3);
    },
  );
});
