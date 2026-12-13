import { expect, test, type Page } from "@playwright/test";
import { Dec } from "./support/decimal";
import { savePageScreenshot } from "./support/screenshot";

const CHECK = { name: "Cost of each swap: live Jupiter quote" };
const QUOTE_COST_BPS = "13.72";

/** A quote as the server reads it live: 1,001.35 USDC for 4,963.56 JUP, 13.72 bps one way against Coingecko's pool prices. */
function readQuote(estimatePerLegBps: string) {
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
    valueOutUsd: "998.6284",
    priceCostUsd: "1.3716",
    networkFeeUsd: "0.0002871",
    fillPriceUsd: "0.2014682",
    costBps: QUOTE_COST_BPS,
    betterThanPriceBps: null,
    differenceBps: new Dec(estimatePerLegBps).minus(QUOTE_COST_BPS).toFixed(),
    // No quote back: the one-way cost is what the trades pay.
    roundTrip: null,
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

/** The demo reads no quote: the server's answer gets one, as a live server would read it. */
async function fakeReadQuote(page: Page): Promise<void> {
  await page.route(/\/api\/headline\/backtest\?/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.quoteCheck = { ...body.quoteCheck, quote: readQuote(body.quoteCheck.estimatePerLegBps) };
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
  await expect(check).toContainText("Quote not read. Demo mode reads no live quote");
  await expect(check).toContainText(
    /Every trade pays the pool model instead: \d+\.\d\d% \(\d+(\.\d)? bps\) a swap on the reserve of .+, the deepest credible pool of JUP\./,
  );
  await expect(check.getByRole("group", { name: /^Source:/ })).toHaveCount(0);
});

test("a read quote shows its cost one way next to the estimate per swap, which way the estimate errs, and its sources", async ({
  page,
}) => {
  await fakeReadQuote(page);
  const check = await runBacktest(page);
  await expect(check).toContainText(
    /(Buying|Selling) \$[\d,.]+ of JUP through Jupiter now costs 0\.14% \(13\.7 bps\) one way, fees included\./,
  );
  await expect(check).toContainText(/The pool model is \d+(\.\d)? bps (above|below) the quote/);
  await expect(check).toContainText("1,001.35 USDC for 4,963.56 JUP: $0.201468 per JUP");
  await expect(check.getByRole("group", { name: "Source: Jupiter quote" })).toBeVisible();
  await expect(check.getByRole("group", { name: "Source: Prices the quote is held against" })).toBeVisible();
  await savePageScreenshot(page, "headline-quote-check");
});
