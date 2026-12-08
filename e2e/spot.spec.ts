import { expect, test } from "@playwright/test";
import { expectChartDrawn } from "./support/chart";
import { USDC_MINT } from "./support/recorded";
import { savePageScreenshot } from "./support/screenshot";

const CANDLES_ROUTE = "/api/spot/candles";

function candlesPool(request: { url: () => string }): string | null {
  return new URL(request.url()).searchParams.get("pool");
}

test("searching another token and picking its pool opens that pool and charts its candles", async ({ page }) => {
  // The demo has candles for the pools it recorded only. A token opens its most liquid pool, so the search answer is
  // changed to make the recorded USDT / USDC pool the most liquid one.
  await page.route("**/api/spot/search?**", async (route) => {
    const answer = await (await route.fetch()).json();
    const pools = answer.pools.map((pool: { name: string }) =>
      pool.name === "USDT / USDC" ? { ...pool, reserveInUsd: "99999999999999" } : pool,
    );
    await route.fulfill({ json: { ...answer, pools } });
  });
  const firstCandles = page.waitForRequest((request) => request.url().includes(CANDLES_ROUTE));
  await page.goto("/");
  const defaultPool = candlesPool(await firstCandles);
  await expectChartDrawn(page);

  await page.getByLabel("Search a token or pool").fill("USDT");
  const result = page.getByRole("button", { name: /^USDT / }).first();
  await expect(result).toContainText("liquidity");
  const [pickedCandles] = await Promise.all([
    page.waitForRequest((request) => request.url().includes(CANDLES_ROUTE)),
    result.click(),
  ]);

  const pickedPool = candlesPool(pickedCandles);
  expect(pickedPool).not.toBeNull();
  expect(pickedPool).not.toBe(defaultPool);
  await expect(page).toHaveURL(new RegExp(`pool=${pickedPool}`));
  await expect(page.getByRole("region", { name: "Price chart" }).getByRole("heading", { name: /USDT/ })).toBeVisible();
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
  await expect(page.getByText("No tokens found.")).toBeVisible();
});

test("the sideways-scroll hint shows only where the pool table overflows", async ({ page }) => {
  await page.goto("/");
  const region = page.getByRole("region", { name: "Pool table, scrolls sideways" });
  await expect(region).toBeVisible();
  const overflows = await region.evaluate((element) => element.scrollWidth > element.clientWidth);
  const hint = page.getByText("Scroll sideways: the table has more columns.");
  if (overflows) await expect(hint).toBeVisible();
  else await expect(hint).toHaveCount(0);
});
