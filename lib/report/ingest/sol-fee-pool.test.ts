import { describe, expect, it } from "vitest";
import { poolListSchema } from "@/lib/coingecko/pool";
import { REPORT_SOL, REPORT_USDC } from "@/lib/test/report-env";
import { sampleAddress } from "@/lib/test/solana-samples";
import { rankSolFeePools } from "./sol-fee-pool";
import { poolListBody } from "./test-fixtures";

const USDT = sampleAddress(30);
const LOOK_ALIKE = sampleAddress(31);
const UNLISTED_QUOTE = sampleAddress(32);
const COINS = { [REPORT_SOL]: "wrapped-solana", [REPORT_USDC]: "usd-coin", [USDT]: "tether" };
const QUOTES = [REPORT_USDC, USDT, REPORT_SOL];

type Spec = Parameters<typeof poolListBody>[0][number];
const pool = (n: number, other: string, reserve: string | null, solIsBase = true): Spec => ({
  address: sampleAddress(40 + n),
  name: `pool ${n}`,
  base: solIsBase ? REPORT_SOL : other,
  quote: solIsBase ? other : REPORT_SOL,
  reserve,
});

function rank(specs: Spec[], coins: Record<string, string> = COINS) {
  const pools = poolListSchema.parse(poolListBody(specs, coins));
  return rankSolFeePools(pools, REPORT_SOL, QUOTES);
}

const choose = (specs: Spec[], coins?: Record<string, string>) => rank(specs, coins)[0] ?? null;

describe("rankSolFeePools", () => {
  it("takes the highest reserve among pools whose other token is a quote asset with a listed coin", () => {
    const picked = choose([
      pool(1, LOOK_ALIKE, "1750882147.6"),
      pool(2, REPORT_USDC, "3613419.99"),
      pool(3, REPORT_USDC, "14346027.09"),
      pool(4, USDT, "9656893.5"),
      pool(5, UNLISTED_QUOTE, "999999999"),
    ]);
    expect(picked).toEqual({ address: sampleAddress(43), name: "pool 3" });
  });

  it("finds the SOL side on either side of the pool", () => {
    expect(choose([pool(1, REPORT_USDC, "100"), pool(2, USDT, "200", false)])).toEqual({
      address: sampleAddress(42),
      name: "pool 2",
    });
  });

  it("compares the reserves as decimals, not as text", () => {
    expect(choose([pool(1, REPORT_USDC, "9000000"), pool(2, USDT, "10000000.5")])?.name).toBe("pool 2");
  });

  it("skips a quote asset that Coingecko does not link to a listed coin, and a pool without a reserve", () => {
    const withoutCoin = { [REPORT_SOL]: "wrapped-solana", [USDT]: "tether" };
    expect(choose([pool(1, REPORT_USDC, "500"), pool(2, USDT, "100"), pool(3, USDT, null)], withoutCoin)?.name).toBe(
      "pool 2",
    );
  });

  it("gives the same pool for a tie, whatever the order of the list", () => {
    const a = pool(1, REPORT_USDC, "100");
    const b = pool(2, USDT, "100");
    expect(choose([a, b])).toEqual(choose([b, a]));
    expect(choose([b, a])?.name).toBe("pool 1");
  });

  it("ranks every qualifying pool by reserve, highest first, and leaves the others out", () => {
    const names = rank([
      pool(1, LOOK_ALIKE, "1750882147.6"),
      pool(2, REPORT_USDC, "3613419.99"),
      pool(3, REPORT_USDC, "14346027.09"),
      pool(4, USDT, "9656893.5"),
      pool(5, UNLISTED_QUOTE, "999999999"),
    ]).map((p) => p.name);
    expect(names).toEqual(["pool 3", "pool 4", "pool 2"]);
  });

  it("gives null when no pool qualifies, and never pairs SOL with itself", () => {
    expect(choose([pool(1, LOOK_ALIKE, "1000"), pool(2, REPORT_SOL, "5000")])).toBeNull();
    expect(choose([])).toBeNull();
    expect(rank([])).toEqual([]);
  });
});
