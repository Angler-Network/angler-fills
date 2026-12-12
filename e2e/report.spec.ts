import { expect, test } from "@playwright/test";
import { BPS, Dec } from "./support/decimal";
import { recordedAtText, recordedWallet } from "./support/recorded";
import { openSourceChip } from "./support/source-chip";
import { savePageScreenshot } from "./support/screenshot";

// Exact values show 12 significant digits, so a sum holds to the rounding of the last digit shown: a relative bound.
const RELATIVE_TOLERANCE = new Dec("1e-10");

/** Whether two figures agree to the rounding of the exact values, measured against the largest operand of the sum. */
function agree(
  actual: InstanceType<typeof Dec>,
  expected: InstanceType<typeof Dec>,
  ...operands: InstanceType<typeof Dec>[]
) {
  const scale = Dec.max(...operands.map((operand) => operand.abs()));
  return actual.minus(expected).abs().lte(scale.times(RELATIVE_TOLERANCE));
}
const UNREAD_REASON = "rate_limited";

test("the report opens the demo wallet with its swaps, its totals and its latency tax", async ({ page }) => {
  const wallet = recordedWallet();
  await page.goto("/report");

  await expect(page).toHaveURL(new RegExp(`/report/${wallet.address}$`));
  await expect(page.getByText(wallet.address)).toBeVisible();

  const rows = page.getByRole("table", { name: "Swaps, most expensive first" }).locator("tbody tr:has(td)");
  await expect(rows.first()).toBeVisible();
  // Each table comes in pages of SWAP_PAGE_SIZE rows, and a button opens the rest.
  const showAll = page
    .getByRole("region", { name: "Swaps, most expensive first" })
    .getByRole("button", { name: "Show all" });
  await expect(rows.first()).toBeVisible();
  if (await showAll.isVisible()) {
    expect(await rows.count()).toBeLessThan(wallet.swaps);
    await showAll.click();
  }
  await expect(rows).toHaveCount(wallet.swaps);
  const tile = (label: string) =>
    page
      .getByRole("region", { name: "What your swaps cost" })
      .getByText(label, { exact: true })
      .locator("xpath=following-sibling::dd[1]");
  // A kind of swap with none has no tile.
  const counted = await Promise.all(
    ["Swaps priced", "No market price", "Unreliable market price", "Invalid amount", "Multiplier not read"].map(
      async (label) => ((await tile(label).count()) === 0 ? 0 : Number(await tile(label).innerText())),
    ),
  );
  expect(counted.reduce((sum, count) => sum + count, 0)).toBe(wallet.swaps);
  await expect(tile("Total cost")).toHaveText(/^-?\$[\d,]+(\.\d+)?$/);
  await expect(tile("Cost")).toHaveText(/^-?[\d,]+\.\d{2}% \(-?[\d,]+(\.\d)? bps\)$/);

  // The swap table names each token by the symbol Coingecko gives it, not only by a shortened mint.
  const { tokenSymbols, latency } = (await (await page.request.get(`/api/report/${wallet.address}`)).json()) as {
    tokenSymbols: Record<string, string>;
    latency: { swaps: { status: string }[] };
  };
  const symbols = Object.values(tokenSymbols);
  expect(symbols.length).toBeGreaterThan(0);
  const tableText = await page.getByRole("table", { name: "Swaps, most expensive first" }).innerText();
  expect(symbols.some((symbol) => tableText.includes(symbol))).toBe(true);
  // Every token of the recorded wallet has a symbol, so a fill price reads "CLAUDIA per SOL", never "per So11…1112".
  expect(tableText).toMatch(/\S+ per \S+/);
  expect(tableText).not.toMatch(/ per [A-Za-z0-9]{4}…[A-Za-z0-9]{4}/);

  const latencyRows = page.getByRole("table", { name: "Latency tax by swap" }).locator("tbody tr");
  const latencyShowAll = page.getByRole("region", { name: "Latency tax" }).getByRole("button", { name: "Show all" });
  if (await latencyShowAll.isVisible()) {
    expect(await latencyRows.count()).toBeLessThan(wallet.swaps);
    await latencyShowAll.click();
  }
  // A swap of two quote assets has no token to compare: one counted line stands for them, not a row each.
  const quoteSwaps = latency.swaps.filter((entry) => entry.status === "quote_swap").length;
  await expect(latencyRows).toHaveCount(wallet.swaps - quoteSwaps);
  if (quoteSwaps > 0) {
    await expect(page.getByRole("region", { name: "Latency tax" })).toContainText(
      new RegExp(`${quoteSwaps} of the ${wallet.swaps} swaps trade no token`),
    );
  }
  await savePageScreenshot(page, "report");
});

test("a row's exact values add up: the total is the price cost plus the network fee, and the bps follow from it", async ({
  page,
}) => {
  const wallet = recordedWallet();
  await page.goto(`/report/${wallet.address}`);

  const first = page.getByRole("table", { name: "Swaps, most expensive first" }).locator("tbody tr").first();
  await first.getByText("Exact values").click();
  const entries = await first
    .locator("dl > div")
    .evaluateAll((items) =>
      items.map((item) => [item.querySelector("dt")?.textContent ?? "", item.querySelector("dd")?.textContent ?? ""]),
    );
  const exact = new Map(entries as [string, string][]);
  const value = (label: string) => new Dec(exact.get(label) ?? "NaN");
  // A row whose fee could not be read has no fee line: its cost is the price cost alone.
  const networkFee = exact.has("Network fee") ? value("Network fee") : new Dec(0);

  expect(
    agree(
      value("Price cost"),
      value("Sold worth").minus(value("Bought worth")),
      value("Sold worth"),
      value("Bought worth"),
    ),
  ).toBe(true);
  expect(agree(value("Total cost"), value("Price cost").plus(networkFee), value("Price cost"), networkFee)).toBe(true);
  const bps = value("Cost in bps");
  expect(agree(bps, value("Total cost").div(value("Sold worth")).times(BPS), bps)).toBe(true);
  expect(value("Fill price, sold per bought").gt(0)).toBe(true);
  expect(value("Market price, sold per bought").gt(0)).toBe(true);
});

test("each group of figures of the report names its source and when it was read, and the page says it shows a recording", async ({
  page,
}) => {
  const wallet = recordedWallet();
  await page.goto(`/report/${wallet.address}`);
  const recorded = `recorded ${recordedAtText()}`;

  await expect(page.getByRole("heading", { name: "Execution report", level: 1 })).toBeVisible();
  await expect(page.getByText("Demo: recorded", { exact: true }).first()).toBeVisible();

  const summary = page.getByRole("region", { name: "What your swaps cost" });
  await expect(summary.getByRole("link", { name: "CoinGecko" })).toHaveAttribute("href", /coingecko\.com/);
  const prices = await openSourceChip(summary, "Market prices and pool liquidity");
  expect(prices).toContain("wallet trades + pool OHLCV + pools");
  expect(prices).toContain(recorded);
  expect(prices).toContain("liquidity is today's value");
  const fees = await openSourceChip(summary, "Network fees");
  expect(fees).toContain("RPC getTransaction");
  expect(fees).toContain(recorded);

  for (const title of ["Cost by token", "Cost by venue", "Cost by day (UTC)"]) {
    const sums = await openSourceChip(page.getByRole("region", { name: title }), "Sums of the priced swaps; prices");
    expect(sums).toContain("wallet trades + pool OHLCV + pools");
    expect(sums).toContain(recorded);
  }

  const swaps = page.getByRole("region", { name: "Swaps, most expensive first" });
  const swapFee = await openSourceChip(swaps, "Network fee");
  expect(swapFee).toContain("RPC getTransaction");
  expect(swapFee).toContain(recorded);
  for (const header of [
    "Fill price (sold per bought)",
    "Market price used (USD)",
    "Network fee (USD)",
    "Cost (USD, bps)",
  ]) {
    await expect(swaps.getByRole("columnheader", { name: header })).toBeVisible();
  }
  const first = swaps.locator("tbody tr").first();
  await expect(first.getByText(/^(Thin|Not thin|Liquidity unknown)$/)).toBeVisible();
  await expect(first.getByRole("link", { name: /open its candles and liquidity at GeckoTerminal/ })).toHaveAttribute(
    "href",
    /^https:\/\/www\.geckoterminal\.com\/solana\/pools\/\w+$/,
  );

  const latency = page.getByRole("region", { name: "Latency tax" });
  await expect(latency.getByRole("link", { name: "News by Angler" })).toBeVisible();
  const news = await openSourceChip(latency, "News");
  expect(news).toContain("news /v1/news");
  expect(news).toContain(recorded);
});

test("a report with fees the RPC did not serve and news that was not read says so on its source lines", async ({
  page,
}) => {
  await page.route("**/api/report/**", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.totals.transactionsNetworkFeeRpcLimited = 2;
    body.totals.swapsNetworkFeeRpcLimited = 2;
    body.latency.news.unreadCoins = [{ symbol: "JUP", reason: UNREAD_REASON }];
    await route.fulfill({ response, json: body });
  });
  await page.goto(`/report/${recordedWallet().address}`);

  await expect(
    page.getByRole("status").filter({ hasText: "The network fees of 2 swaps are not in the total cost." }),
  ).toContainText("2 transactions were refused");
  const summaryFees = await openSourceChip(page.getByRole("region", { name: "What your swaps cost" }), "Network fees");
  expect(summaryFees).toContain("2 transactions not read (RPC limited)");
  const tableFee = await openSourceChip(
    page.getByRole("region", { name: "Swaps, most expensive first" }),
    "Network fee",
  );
  expect(tableFee).toContain("2 transactions not read (RPC limited)");
  const news = await openSourceChip(page.getByRole("region", { name: "Latency tax" }), "News");
  expect(news).toContain("news of 1 coin not read: JUP");
});

test("an open source chip stays inside a 390 px screen, and Tab closes it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // A live-shaped read: the chip shows an age, and a second chip sits late in its row.
  await page.route("**/api/report/**", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const readAt = new Date(Date.now() - 20_000).toISOString();
    for (const key of Object.keys(body.provenance)) {
      body.provenance[key] = {
        ...body.provenance[key],
        mode: "live",
        readAt,
        servedAt: new Date().toISOString(),
        cacheSeconds: 60,
      };
    }
    await route.fulfill({ response, json: body });
  });
  await page.goto(`/report/${recordedWallet().address}`);

  const chip = page
    .getByRole("region", { name: "What your swaps cost" })
    .getByRole("group", { name: "Source: Network fees" });
  await expect(chip.getByRole("button")).toHaveText(/^\d+ s ago$/);
  await chip.getByRole("button").click();
  const panel = chip.locator('div[tabindex="-1"]');
  const box = await panel.boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await chip.getByRole("button").press("Tab");
  await expect(panel).toHaveCount(0);
});
