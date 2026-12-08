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
    ["a page of 2 of 5 priced", 2, ["p0", "p1", "n1", "u1", "i1"], 3, 2],
    ["a page that holds every priced row", 20, ["p0", "p1", "p2", "p3", "p4", "n1", "u1", "i1"], 0, 5],
  ])("with %s lists the rows without a priced cost too", (_name, shown, ids, hidden, unpricedFrom) => {
    const page = pageSwapRows(rows, shown);
    expect(page.visible.map((row) => row.id)).toEqual(ids);
    expect(page.hidden).toBe(hidden);
    expect(page.unpricedFrom).toBe(unpricedFrom);
    expect(page.unpricedCount).toBe(3);
  });
});
