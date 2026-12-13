import { expect, test, type Page } from "@playwright/test";
import { Dec } from "./support/decimal";
import { savePageScreenshot } from "./support/screenshot";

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

/** A quote as the server reads it live: 1,001.35 USDC for 4,963.56 JUP, 13.72 bps one way against Coingecko's pool prices. */
function readQuote(estimatePerLegBps: string, sized: typeof SIZED | null) {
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
    sized,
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
async function fakeReadQuote(page: Page, sized: typeof SIZED | null): Promise<void> {
  await page.route(/\/api\/headline\/backtest\?/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.quoteCheck = { ...body.quoteCheck, quote: readQuote(body.quoteCheck.estimatePerLegBps, sized) };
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

test("a read quote shows what each swap of a trade costs against a 1 USD quote of the same pair, and its sources", async ({
  page,
}) => {
  await fakeReadQuote(page, SIZED);
  const check = await runBacktest(page);
  await expect(check).toContainText(
    /Cost at today's route, quoted .+: Buying \$1,000 of JUP costs 0\.20% \(20 bps\) and selling it back 0\.30% \(30 bps\), against a 1 USD quote of the same pair, with the network fee\./,
  );
  await expect(check).toContainText(/The pool model is \d+(\.\d)? bps (above|below) the quote/);
  await expect(check).toContainText("1,001.35 USDC for 4,963.56 JUP: $0.201468 per JUP");
  await expect(check).toContainText(
    "Entry at size: 1,001.35 USDC for 4,963.56 JUP; 1 USD reference: 1 USDC for 4.9668 JUP.",
  );
  await expect(check.getByRole("group", { name: "Source: Jupiter quote" })).toBeVisible();
  await expect(check.getByRole("group", { name: "Source: Prices the quote is held against" })).toBeVisible();
  await savePageScreenshot(page, "headline-quote-check");
});

test("a read quote without its sized quotes shows its cost one way against Coingecko's price", async ({ page }) => {
  await fakeReadQuote(page, null);
  const check = await runBacktest(page);
  await expect(check).toContainText(
    /(Buying|Selling) \$[\d,.]+ of JUP through Jupiter now costs 0\.14% \(13\.7 bps\) one way against Coingecko's price, fees included\./,
  );
});
