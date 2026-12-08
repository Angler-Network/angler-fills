import { expect, test } from "@playwright/test";
import { expectChartDrawn } from "./support/chart";
import { recordedAtText, USDC_MINT } from "./support/recorded";
import { savePageScreenshot } from "./support/screenshot";

const CANDLES_ROUTE = "/api/spot/candles";

function candlesPool(request: { url: () => string }): string | null {
  return new URL(request.url()).searchParams.get("pool");
}

test("searching another token and picking its pool opens that pool and charts its candles", async ({ page }) => {
  const firstCandles = page.waitForRequest((request) => request.url().includes(CANDLES_ROUTE));
  await page.goto("/");
  const defaultPool = candlesPool(await firstCandles);
  await expectChartDrawn(page);

  await page.getByLabel("Search a token or pool").fill("USDT");
  const result = page.getByRole("button", { name: /^USDT \/ USDC/ }).first();
  await expect(result).toContainText("liquidity");
  const [pickedCandles] = await Promise.all([
    page.waitForRequest((request) => request.url().includes(CANDLES_ROUTE)),
    result.click(),
  ]);

  const pickedPool = candlesPool(pickedCandles);
  expect(pickedPool).not.toBeNull();
  expect(pickedPool).not.toBe(defaultPool);
  await expect(page).toHaveURL(new RegExp(`pool=${pickedPool}`));
  await expect(
    page.getByRole("region", { name: "Price chart" }).getByRole("heading", { name: "USDT / USDC" }),
  ).toBeVisible();
  await expectChartDrawn(page);
  await savePageScreenshot(page, "spot");
});

for (const { label, timeframe } of [
  { label: "1m", timeframe: "minute" },
  { label: "1D", timeframe: "day" },
]) {
  test(`the ${label} button loads that timeframe's candles and the chart stays drawn`, async ({ page }) => {
    await page.goto("/");
    await expectChartDrawn(page);

    const [candles] = await Promise.all([
      page.waitForResponse((response) => response.url().includes(CANDLES_ROUTE)),
      page.getByRole("button", { name: label, exact: true }).click(),
    ]);

    expect(new URL(candles.url()).searchParams.get("timeframe")).toBe(timeframe);
    expect(candles.ok()).toBe(true);
    await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expectChartDrawn(page);
  });
}

// Pools and search answer what Coingecko answers; the browser fakes the answer for the states a recording does not hold.
const POOLS_ROUTE = "**/api/spot/pools?**";
const SEARCH_ROUTE = "**/api/spot/search?**";
const COINGECKO_DOWN = { error: "Coingecko could not be read. Try again in a moment." };

const PROVENANCE = {
  source: "CG token pools",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
  readAt: "2026-12-08T15:03:15.000Z",
  mode: "demo",
  cacheSeconds: null,
};
const poolsAnswer = (pools: unknown[]) => ({ provenance: PROVENANCE, thinPoolLiquidityUsd: "1000", pools });

const emptyAndErrorStates = [
  {
    name: "a token with no pool",
    answer: { status: 200, json: poolsAnswer([]) },
    expected: [
      "Coingecko lists no pool for this token, so there is no chart.",
      "Coingecko lists no pools for this token.",
    ],
  },
  {
    name: "Coingecko failing",
    answer: { status: 503, json: COINGECKO_DOWN },
    expected: [COINGECKO_DOWN.error, COINGECKO_DOWN.error],
  },
];

for (const { name, answer, expected } of emptyAndErrorStates) {
  test(`${name} says so instead of drawing a chart`, async ({ page }) => {
    await page.route(POOLS_ROUTE, (route) => route.fulfill(answer));
    await page.goto(`/?token=${USDC_MINT}`);

    const chartPanel = page.getByRole("region", { name: "Price chart" });
    await expect(chartPanel.getByText(expected[0] ?? "")).toBeVisible();
    await expect(page.getByRole("region", { name: "Pools" }).getByText(expected[1] ?? "")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await savePageScreenshot(page, `spot-${name.replaceAll(" ", "-")}`);
  });
}

test("a search with no match says no pools were found", async ({ page }) => {
  await page.route(SEARCH_ROUTE, (route) => route.fulfill({ json: poolsAnswer([]) }));
  await page.goto("/");

  await page.getByLabel("Search a token or pool").fill("zzzzzz");
  await expect(page.getByText("No pools found.")).toBeVisible();
});

// The same page on a phone and on a desktop: the source and the time sit next to the figures on both.
test("every figure of the spot screen says its source and when it was read, and the page says it is a recording", async ({
  page,
}) => {
  await page.goto("/");
  await expectChartDrawn(page);
  const recorded = recordedAtText();

  await expect(page.getByRole("heading", { name: "Spot", level: 1 })).toBeVisible();
  await expect(page.getByText("Demo: recorded", { exact: true }).first()).toBeVisible();

  const chart = page.getByRole("region", { name: "Price chart" });
  await expect(chart.getByText(`Price: CoinGecko CG token pools · recorded ${recorded}`)).toBeVisible();
  await expect(
    chart.getByText(
      new RegExp(
        `^Candles: CoinGecko CG pool OHLCV · recorded ${recorded} · \\d+ 1h candles, last \\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d UTC$`,
      ),
    ),
  ).toBeVisible();

  const pools = page.getByRole("region", { name: "Pools" });
  for (const header of ["Price (USD)", "Liquidity (USD)", "24h volume (USD)"]) {
    await expect(pools.getByRole("columnheader", { name: header })).toBeVisible();
  }
  await expect(
    pools.getByText(
      `Pools, price, liquidity and volume: CoinGecko CG token pools · recorded ${recorded} · liquidity is today's value`,
    ),
  ).toBeVisible();

  await page.getByLabel("Search a token or pool").fill("JUP");
  await expect(page.getByText(`Search results: CoinGecko CG pool search · recorded ${recorded}`)).toBeVisible();
});

test("a live read says the time it was read, its age and how long the server may cache it", async ({ page }) => {
  const readAt = new Date(Date.now() - 90_000).toISOString();
  await page.route(POOLS_ROUTE, async (route) => {
    const answer = await (await route.fetch()).json();
    await route.fulfill({
      json: { ...answer, provenance: { ...answer.provenance, mode: "live", readAt, cacheSeconds: 60 } },
    });
  });
  await page.goto("/");

  const clock = readAt.slice("yyyy-mm-ddT".length, "yyyy-mm-ddThh:mm:ss".length);
  await expect(
    page
      .getByRole("region", { name: "Pools" })
      .getByText(new RegExp(`read ${clock} UTC \\(1 min ago\\) · cache up to 60 s`)),
  ).toBeVisible();
});

test("a pool with less liquidity than the limit is badged thin, in the table and in the chart header", async ({
  page,
}) => {
  let poolCount = 0;
  await page.route(POOLS_ROUTE, async (route) => {
    const answer = await (await route.fetch()).json();
    poolCount = answer.pools.length;
    const thin = answer.pools.map((pool: object) => ({ ...pool, reserveInUsd: "780" }));
    await route.fulfill({ json: { ...answer, pools: thin } });
  });
  await page.goto("/");

  await expect(page.getByRole("region", { name: "Price chart" }).getByText("Thin pool", { exact: true })).toBeVisible();
  expect(poolCount).toBeGreaterThan(0);
  await expect(page.getByRole("region", { name: "Pools" }).getByText("Thin", { exact: true })).toHaveCount(poolCount);
});
