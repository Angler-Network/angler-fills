import { expect, test, type Page } from "@playwright/test";
import { Dec } from "../support/decimal";
import { savePageScreenshot } from "../support/screenshot";

const CHECK = { name: "Cost of each swap: live Jupiter quote" };
const QUOTE_COST_BPS = "13.72";

/**
 * The cost of the trade's two swaps measured against 1 USD quotes of the same pair: the entry loses 20 bps to its size
 * (1,001.35 USDC for 4,963.56 JUP against 1 USDC for 4.966802 JUP), the exit 30 bps (4,963.56 JUP for 995 USDC against
 * 4.96 JUP for 0.997278 USDC). The cost figures are `sizeCostBps` of those amounts, at the route's 12 digits.
 */
const SIZED = {
  referenceUsd: "1",
  entry: {
    inAmount: "1001350347",
    outAmount: "4963562237",
    referenceInAmount: "1000000",
    referenceOutAmount: "4966802",
    route: ["Meteora DLMM", "Whirlpool"],
    impactBps: "19.9992990219",
    costBps: "19.9992990219",
  },
  exit: {
    inAmount: "4963562237",
    outAmount: "995000000",
    referenceInAmount: "4960000",
    referenceOutAmount: "997278",
    route: ["Whirlpool", "Meteora DLMM"],
    impactBps: "30.0025582141",
    costBps: "30.0025582141",
  },
};

/** The network fee of one swap, $0.0002871 on $1,000: 0.002871 bps. */
const FEE_BPS = "0.002871";
const ONE_WAY = {
  valueOutUsd: "998.6284",
  priceCostUsd: "1.3716",
  fillPriceUsd: "0.2014682",
  costBps: QUOTE_COST_BPS,
  betterThanPriceBps: null,
};

/** The one cost the server answers: each swap's measure plus the fee with the sized quotes, else the one-way fallback. */
function costOf(sized: typeof SIZED | null) {
  if (sized === null) {
    const oneWay = new Dec(QUOTE_COST_BPS);
    return {
      method: "one_way_against_coingecko",
      entryBps: oneWay.toFixed(),
      exitBps: oneWay.toFixed(),
      entryImpactBps: null,
      exitImpactBps: null,
      routeBps: null,
      networkFeeBps: FEE_BPS,
      roundTripBps: oneWay.times(2).toFixed(),
      repeatBps: "2",
    };
  }
  // The direct round trip: 1,001.35 USDC in, 995 USDC back, 63.4 bps; less both impacts, 13.4 bps of route fees.
  const trip = new Dec(1).minus(new Dec(sized.exit.outAmount).div(sized.entry.inAmount)).times(10_000);
  const route = trip.minus(sized.entry.costBps).minus(sized.exit.costBps);
  const entry = new Dec(sized.entry.costBps).plus(route.div(2)).plus(FEE_BPS);
  const exit = new Dec(sized.exit.costBps).plus(route.div(2)).plus(FEE_BPS);
  return {
    method: "sized_quotes",
    entryBps: entry.toFixed(),
    exitBps: exit.toFixed(),
    entryImpactBps: sized.entry.costBps,
    exitImpactBps: sized.exit.costBps,
    routeBps: route.toFixed(),
    networkFeeBps: FEE_BPS,
    roundTripBps: entry.plus(exit).toFixed(),
    repeatBps: "2",
  };
}

/** A quote as the server reads it live: 1,001.35 USDC for 4,963.56 JUP. */
function readQuote(sized: typeof SIZED | null) {
  return {
    status: "read",
    input: { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", decimals: 6, priceUsd: "0.998651" },
    output: {
      mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
      symbol: "JUP",
      decimals: 6,
      priceUsd: "0.2011918338",
    },
    pricePool: { address: "C1MgLojNLWBKADvu9BHdtgzz1oZX4dZ5zGdGcgvvW8Wz", name: "JUP / SOL" },
    inAmount: "1001350347",
    outAmount: "4963562237",
    route: ["Meteora DLMM", "Whirlpool"],
    valueInUsd: "1000",
    networkFeeUsd: "0.0002871",
    cost: costOf(sized),
    sized,
    oneWay: sized === null ? ONE_WAY : null,
    quoteProvenance: {
      source: "swap API /quote",
      endpoint: "/swap/v1/quote",
      readAt: new Date().toISOString(),
      mode: "live",
      cacheSeconds: null,
    },
    pricesProvenance: {
      source: "token pools (the token's, USDC's)",
      endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
      readAt: new Date().toISOString(),
      mode: "live",
      cacheSeconds: 60,
    },
  };
}

/** The demo reads no quote: the server's answer gets one, as a live server would read it, and drops the pool model. */
async function fakeReadQuote(page: Page, sized: typeof SIZED | null): Promise<void> {
  await page.route(/\/api\/headline\/backtest\?/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.quoteCheck = { ...body.quoteCheck, estimatePerLegBps: null, quote: readQuote(sized) };
    await route.fulfill({ response, json: body });
  });
}

async function runBacktest(page: Page) {
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  return page.getByRole("region", CHECK);
}

test("in demo mode the totals say no live quote was read, and why, next to the estimate of one swap", async ({
  page,
}) => {
  const check = await runBacktest(page);
  await expect(check).toContainText("Fallback, no quote. Demo mode reads no live quote");
  await expect(check).toContainText(
    /Every trade pays the pool model instead: \d+\.\d\d% \(\d+(\.\d)? bps\) a swap on the reserve of .+, the deepest credible pool of JUP\./,
  );
  await expect(check.getByRole("group", { name: /^Source:/ })).toHaveCount(0);
});

test("a read quote shows one cost: each swap against a 1 USD quote of the same pair, the round trip, and its sources", async ({
  page,
}) => {
  await fakeReadQuote(page, SIZED);
  const check = await runBacktest(page);
  await expect(check).toContainText(
    /Backtest quote \(\d\d:\d\d UTC\) at today's route: Buying \$1,000 of JUP and selling it straight back costs 0\.63% \(63\.4 bps\) for the round trip, network fees included\. Of that, the size moves the price 0\.20% \(20 bps\) on the way in and 0\.30% \(30 bps\) on the way out, against a 1 USD quote of the same pair; 0\.13% \(13\.4 bps\) is the route's pool fees and spread, which a quote of any size pays\./,
  );
  await expect(check).toContainText("Quotes of the same pair a few minutes apart can differ by several bps.");
  await expect(check).not.toContainText("pool model");
  await expect(check).toContainText(
    "Entry at size: 1,001.35 USDC for 4,963.56 JUP; 1 USD reference: 1 USDC for 4.9668 JUP.",
  );
  await expect(check.getByRole("group", { name: "Source: Jupiter quotes" })).toBeVisible();
  await expect(check.getByRole("group", { name: "Source: Price that sets the quote's size" })).toBeVisible();
  await savePageScreenshot(page, "headline-quote-check");
});

test("a read quote without its sized quotes says it is the fallback, one way against Coingecko's price", async ({
  page,
}) => {
  await fakeReadQuote(page, null);
  const check = await runBacktest(page);
  await expect(check).toContainText(
    /Fallback, no sized quote\. Backtest quote \(\d\d:\d\d UTC\): Buying \$1,000 of JUP through Jupiter costs 0\.14% \(13\.7 bps\) one way against Coingecko's price, fees included, counted for the exit too\. The round trip is 0\.27% \(27\.4 bps\)\./,
  );
  await expect(check).toContainText("1,001.35 USDC for 4,963.56 JUP: $0.201468 per JUP");
});
