import { expect, test } from "@playwright/test";
import { expectChartDrawn } from "./support/chart";
import { openDetails } from "./support/details";
import { fakeQuotes } from "./support/jupiter";
import { USDC_MINT } from "./support/recorded";
import { openSourceChip } from "./support/source-chip";
import { savePageScreenshot } from "./support/screenshot";

const CANDLES_ROUTE = "/api/spot/candles";
const MS_PER_HOUR = 3_600_000;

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
  await page.goto("/swap");
  const defaultPool = candlesPool(await firstCandles);
  await expectChartDrawn(page);

  await page.getByLabel("Search a token or pool").fill("USDT");
  const result = page
    .getByRole("listbox")
    .getByRole("option", { name: /^USDT / })
    .first();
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
    await page.goto("/swap");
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
const COINGECKO_DOWN = { error: "upstream_failed", message: "Coingecko could not be read. Try again in a moment." };

const PROVENANCE = {
  source: "token pools",
  endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
  readAt: "2026-12-08T15:03:15.000Z",
  mode: "demo",
  cacheSeconds: null,
};
const poolsAnswer = (pools: unknown[]) => ({
  provenance: PROVENANCE,
  thinPoolLiquidityUsd: "1000",
  maxLiquidityToVolume: "100",
  activeTradeShare: "0.25",
  pools,
});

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
    expected: [COINGECKO_DOWN.message, COINGECKO_DOWN.message],
  },
];

for (const { name, answer, expected } of emptyAndErrorStates) {
  test(`${name} says so instead of drawing a chart`, async ({ page }) => {
    await page.route(POOLS_ROUTE, (route) => route.fulfill(answer));
    await page.goto(`/swap?token=${USDC_MINT}`);

    const chartPanel = page.getByRole("region", { name: "Price chart" });
    await expect(chartPanel.getByText(expected[0] ?? "")).toBeVisible();
    await expect(page.getByRole("region", { name: "Pools" }).getByText(expected[1] ?? "")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await savePageScreenshot(page, `spot-${name.replaceAll(" ", "-")}`);
  });
}

test("a search with no match says no pools were found", async ({ page }) => {
  await page.route(SEARCH_ROUTE, (route) => route.fulfill({ json: poolsAnswer([]) }));
  await page.goto("/swap");

  await page.getByLabel("Search a token or pool").fill("zzzzzz");
  await expect(page.getByText("No tokens found.")).toBeVisible();
});

test("the sideways-scroll hint shows only where the pool table overflows", async ({ page }) => {
  await page.goto("/swap");
  const region = page.getByRole("region", { name: "Pool table, scrolls sideways" }).first();
  await expect(region).toBeVisible();
  const overflows = await region.evaluate((element) => element.scrollWidth > element.clientWidth);
  const hint = page.getByText("Scroll sideways: the table has more columns.").first();
  if (overflows) await expect(hint).toBeVisible();
  else await expect(hint).toHaveCount(0);
});

test("the swap card is next to the chart on a desktop and right after it on a phone, with the pools last", async ({
  page,
  isMobile,
}) => {
  await page.goto("/swap");
  const box = async (name: string) => {
    const region = page.getByRole("region", { name, exact: true });
    await expect(region).toBeVisible();
    const found = await region.boundingBox();
    if (found === null) throw new Error(`${name} has no box`);
    return found;
  };
  const chart = await box("Price chart");
  const swap = await box("Swap");
  const pools = await box("Pools");
  if (isMobile) {
    expect(swap.y).toBeGreaterThan(chart.y + chart.height - 1);
    expect(pools.y).toBeGreaterThan(swap.y + swap.height - 1);
  } else {
    expect(swap.x).toBeGreaterThan(chart.x + chart.width - 1);
    expect(pools.y).toBeGreaterThan(chart.y + chart.height - 1);
  }
});

test("the pools stay under the chart when a quote makes the swap card taller than both", async ({ page, isMobile }) => {
  test.skip(isMobile, "The desktop layout only: a phone has one column.");
  await fakeQuotes(page, 80);
  await page.goto("/swap");
  const pools = page.getByRole("region", { name: "Pools" });
  await expect(pools).toBeVisible();
  // The chart grows by its candle source line once its candles are read: measure after that, not before.
  await expect(page.getByRole("group", { name: "Source: Candles" })).toBeVisible();
  const before = await pools.boundingBox();
  const chart = await page.getByRole("region", { name: "Price chart", exact: true }).boundingBox();

  await page.getByLabel("You pay").fill("1");
  await expect(page.getByRole("region", { name: "Cost estimate" })).toBeVisible();
  await openDetails(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const swap = await page.getByRole("region", { name: "Swap", exact: true }).boundingBox();
  const after = await pools.boundingBox();
  if (before === null || chart === null || swap === null || after === null) throw new Error("A card has no box.");
  expect(swap.height).toBeGreaterThan(chart.height + before.height);
  expect(after.y).toBeCloseTo(before.y, 0);
  await savePageScreenshot(page, "spot-quote-open-pools-under-chart");
});

test("a phone shows 5 pools until Show all, and the Swap button stays in view once a quote is shown", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The phone layout only.");
  await fakeQuotes(page, 80);
  await page.goto("/swap");
  const rows = page.getByRole("region", { name: "Pools" }).locator("tbody tr");
  await expect(rows.filter({ visible: true })).toHaveCount(5);
  await page.getByRole("button", { name: /^Show all \d+ pools$/ }).click();
  expect(await rows.filter({ visible: true }).count()).toBeGreaterThan(5);

  await page.getByLabel("You pay").fill("1");
  const strip = page.getByRole("region", { name: "Cost estimate" });
  await expect(strip).toBeVisible();
  await strip.scrollIntoViewIfNeeded();
  const swap = page.getByRole("button", { name: "Swap", exact: true });
  await expect(swap).toBeInViewport();
  await savePageScreenshot(page, "spot-phone-swap-sticky");
});

test("the demo lists the recorded tokens and finds one by its symbol in any case", async ({ page }) => {
  await page.goto("/swap");
  const recorded = page.getByRole("group", { name: "Recorded tokens" });
  for (const symbol of ["JUP", "SOL", "USDT"])
    await expect(recorded.getByRole("button", { name: symbol })).toBeVisible();

  await page.getByLabel("Search a token or pool").fill("jup");
  await expect(page.getByRole("listbox").getByRole("option", { name: /^JUP/ }).first()).toBeVisible();
  await expect(page.getByText("Demo mode has recorded")).toHaveCount(0);

  await page.getByLabel("Search a token or pool").fill("");
  await recorded.getByRole("button", { name: "USDT" }).click();
  await expect(page).toHaveURL(/token=Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB/);
});

test("a search the demo has no recording for names the tokens it has", async ({ page }) => {
  await page.goto("/swap");
  await page.getByLabel("Search a token or pool").fill("zzzzqqqq");
  await expect(
    page.getByText("Demo mode has recorded JUP, SOL and USDT only. Run with COINGECKO_API_KEY for any token."),
  ).toBeVisible();
  await savePageScreenshot(page, "spot-demo-search-unrecorded");
});

test("the search is a combobox: arrow keys move the highlight, Enter opens the highlighted token, no row is cut", async ({
  page,
}) => {
  await page.goto("/swap");
  const search = page.getByLabel("Search a token or pool");
  await search.fill("SOL");
  const list = page.getByRole("listbox", { name: "Search results" });
  const options = list.getByRole("option");
  await expect(options.nth(1)).toBeVisible();
  await expect(options.first()).toHaveAttribute("aria-selected", "true");

  const [rowHeight, listHeight, listScroll] = await Promise.all([
    options.first().evaluate((row) => row.getBoundingClientRect().height),
    list.evaluate((element) => element.clientHeight),
    list.evaluate((element) => element.scrollHeight),
  ]);
  expect(listScroll).toBeGreaterThan(listHeight);
  expect(listHeight % rowHeight).toBeLessThan(1);

  await search.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(search).toHaveAttribute("aria-activedescendant", (await options.nth(1).getAttribute("id")) ?? "");
  await search.press("ArrowUp");
  await expect(options.first()).toHaveAttribute("aria-selected", "true");
  await search.press("ArrowUp");
  await expect(options.last()).toHaveAttribute("aria-selected", "true");
  await expect(options.last()).toBeInViewport();
  await savePageScreenshot(page, "spot-search-keyboard");

  const mint = await options
    .last()
    .getByTitle(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
    .getAttribute("title");
  await search.press("Enter");
  await expect(page).toHaveURL(new RegExp(`token=${mint}`));
});

test("while the candles load the chart says so, and a screen reader is not told there is no data", async ({ page }) => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/spot/candles?**", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/swap");

  await expect(page.getByText("Loading candles…")).toBeVisible();
  // The widget's own summary reads "1h, candles: no data." until the candles arrive: the chart is hidden from a screen reader until then.
  const chart = page.getByRole("group", { name: "Pool price candles" });
  await expect(chart).toHaveCount(0);
  await savePageScreenshot(page, "spot-loading-candles");

  release();
  await expectChartDrawn(page);
  await expect(chart).toHaveCount(1);
  await expect(page.getByText("Loading candles…")).toHaveCount(0);
});

test("a chart whose newest candle is older than the limit is badged Stale, and a fresh one is not", async ({
  page,
}) => {
  await page.goto("/swap");
  await expectChartDrawn(page);
  const header = page.getByRole("region", { name: "Price chart" });
  await expect(header.getByText("Stale", { exact: true })).toHaveCount(0);

  await page.route("**/api/spot/candles?**", async (route) => {
    const answer = await (await route.fetch()).json();
    // The recording's newest candle can be a few seconds after the recorded read time: the read is moved an hour on.
    const readAt = new Date(Date.parse(answer.provenance.readAt) + MS_PER_HOUR).toISOString();
    await route.fulfill({ json: { ...answer, provenance: { ...answer.provenance, readAt }, staleAfterSeconds: 1 } });
  });
  await page.getByRole("button", { name: "1m", exact: true }).click();
  await expect(header.getByText("Stale", { exact: true })).toBeVisible();
  expect(await openSourceChip(header, "Candles")).toMatch(/min before the read/);
  await savePageScreenshot(page, "spot-stale-candle");
});
