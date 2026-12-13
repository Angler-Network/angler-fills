import { expect, test, type Page } from "@playwright/test";
import { Dec } from "./support/decimal";
import { quoteAnswer, quoteAtCost } from "./support/jupiter";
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
  const [method, entry, exit] =
    sized === null
      ? ["one_way_against_coingecko", new Dec(QUOTE_COST_BPS), new Dec(QUOTE_COST_BPS)]
      : ["sized_quotes", new Dec(sized.entry.costBps).plus(FEE_BPS), new Dec(sized.exit.costBps).plus(FEE_BPS)];
  return {
    method,
    entryBps: entry.toFixed(),
    exitBps: exit.toFixed(),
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

/**
 * The page's live line asks /api/swap/quote again for the entry at size and at its reference: Jupiter answers what the
 * backtest's sized quotes hold, so the line must show the backtest's entry cost.
 */
async function fakeLiveQuotes(page: Page, sized: typeof SIZED): Promise<void> {
  const outOf: Record<string, string> = {
    [sized.entry.inAmount]: sized.entry.outAmount,
    [sized.entry.referenceInAmount]: sized.entry.referenceOutAmount,
  };
  await page.route("**/api/swap/quote?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const pair = {
      inputMint: params.get("inputMint") ?? "",
      outputMint: params.get("outputMint") ?? "",
      amount: params.get("amount") ?? "",
    };
    const outAmount = outOf[pair.amount] ?? "0";
    return route.fulfill({
      json: quoteAnswer({ ...quoteAtCost(pair, 0), outAmount, otherAmountThreshold: outAmount }),
    });
  });
}

/** The demo reads no quote: the server's answer gets one, as a live server would read it, and drops the pool model. */
async function fakeReadQuote(page: Page, sized: typeof SIZED | null): Promise<void> {
  if (sized !== null) await fakeLiveQuotes(page, sized);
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
    /Cost at today's route, quoted \d\d:\d\d UTC: Buying \$1,000 of JUP costs 0\.20% \(20 bps\) and selling it back 0\.30% \(30 bps\), each against a 1 USD quote of the same pair, network fee included\. The round trip is 0\.50% \(50 bps\)\./,
  );
  await expect(check).toContainText("Quotes of the same pair a few seconds apart differ by about 2 bps.");
  await expect(check).not.toContainText("pool model");
  await expect(check).toContainText(
    "Entry at size: 1,001.35 USDC for 4,963.56 JUP; 1 USD reference: 1 USDC for 4.9668 JUP.",
  );
  await expect(check).toContainText(
    /Now, read again every 10 seconds: the entry swap \(1,001\.35 USDC\) costs 0\.20% \(20 bps\), read \d+ \w+ \d{4}, \d\d:\d\d:\d\d UTC\./,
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
    /Fallback, no sized quote\. Buying \$1,000 of JUP through Jupiter, quoted \d\d:\d\d UTC, costs 0\.14% \(13\.7 bps\) one way against Coingecko's price, fees included, counted for the exit too\. The round trip is 0\.27% \(27\.4 bps\)\./,
  );
  await expect(check).toContainText("1,001.35 USDC for 4,963.56 JUP: $0.201468 per JUP");
});
