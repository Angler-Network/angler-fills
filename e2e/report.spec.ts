import { expect, type Page, test } from "@playwright/test";
import { BPS, Dec } from "./support/decimal";
import { recordedAtText, recordedWallet } from "./support/recorded";
import { SIGNING_URL } from "./support/servers";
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

/** The totals and the sums by token, venue and day sit behind "Details"; a test that reads them opens it first. */
async function openDetails(page: Page) {
  await page.getByText("Details", { exact: true }).click();
}

/** The list of swaps, one line for each transaction. */
const swapLines = (page: Page) =>
  page.getByRole("table", { name: "Swaps", exact: true }).locator("tbody > tr:has(th button[aria-expanded])");

test("the report opens the demo wallet with its swaps, its totals and its news", async ({ page }) => {
  const wallet = recordedWallet();
  const { rows, tokenSymbols, latency } = (await (await page.request.get(`/api/report/${wallet.address}`)).json()) as {
    rows: { swap: { txSignature: string } }[];
    tokenSymbols: Record<string, string>;
    latency: { status: string; totals: { swapsWithNews: number } };
  };
  await page.goto("/report");

  await expect(page).toHaveURL(new RegExp(`/report/${wallet.address}$`));
  await expect(page.getByText(wallet.address)).toBeVisible();

  // One line for each transaction; a route through two pools is one line with two legs.
  const lines = swapLines(page);
  await expect(lines.first()).toBeVisible();
  const showAll = page.getByRole("region", { name: "Swaps", exact: true }).getByRole("button", { name: "Show all" });
  if (await showAll.isVisible()) {
    expect(await lines.count()).toBeLessThan(wallet.swaps);
    await showAll.click();
  }
  await expect(lines).toHaveCount(new Set(rows.map((row) => row.swap.txSignature)).size);

  await openDetails(page);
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

  // The list names each token by the symbol Coingecko gives it, not only by a shortened mint.
  const symbols = Object.values(tokenSymbols);
  expect(symbols.length).toBeGreaterThan(0);
  const swaps = page.getByRole("table", { name: "Swaps", exact: true });
  const listText = await swaps.innerText();
  expect(symbols.some((symbol) => listText.includes(symbol))).toBe(true);
  expect(listText).toMatch(/\S+ → \S+/);
  expect(listText).not.toMatch(/ → [A-Za-z0-9]{4}…[A-Za-z0-9]{4}/);
  // Every token of the recorded wallet has a symbol, so a fill price reads "CLAUDIA per SOL", never "per So11…1112".
  await lines.first().getByRole("button").click();
  const detailText = await swaps.innerText();
  expect(detailText).toMatch(/\S+ per \S+/);
  expect(detailText).not.toMatch(/ per [A-Za-z0-9]{4}…[A-Za-z0-9]{4}/);

  // The news section is one line when no swap came within the window of a headline; otherwise it lists those swaps.
  const news = page.getByRole("region", { name: "News before your swaps" });
  const withNews = latency.status === "ready" ? latency.totals.swapsWithNews : 0;
  if (withNews === 0) {
    await expect(news).toContainText(/No swap of this wallet came within \d+ min of a headline\./);
    await expect(news.getByRole("table")).toHaveCount(0);
  } else {
    const newsRows = news.getByRole("table", { name: "Latency tax by swap" }).locator("tbody tr");
    const newsShowAll = news.getByRole("button", { name: "Show all" });
    if (await newsShowAll.isVisible()) await newsShowAll.click();
    await expect(newsRows).toHaveCount(withNews);
  }
  await lines.first().getByRole("button").click();
  await savePageScreenshot(page, "report");
});

test("the report opens with a verdict, and the rates in its sentence are those of the cost by pool block", async ({
  page,
}) => {
  await page.goto(`/report/${recordedWallet().address}`);

  const verdict = page.getByRole("region", { name: /^This wallet (paid|beat)/ });
  await expect(verdict.getByRole("heading")).toHaveText(/^This wallet paid -?\$[\d,]+(\.\d+)?$/);
  await expect(verdict).toContainText(/\d+ swaps?, \d+ priced/);
  await expect(verdict).toContainText("Benchmark: arrival price");
  await expect(verdict.getByRole("link", { name: /^Swap .+ with the cost shown first$/ })).toHaveAttribute(
    "href",
    /^\/swap\?token=/,
  );

  const poolRates = await page
    .getByRole("table", { name: "Cost by pool" })
    .locator("tbody tr td:nth-child(6)")
    .allInnerTexts();
  expect(poolRates.length).toBeGreaterThan(0);
  const sentenceRates = (await verdict.innerText()).match(/-?\d[\d,]*\.\d{2}% \(-?[\d,]+(?:\.\d)? bps\)/g) ?? [];
  // The first is the total of the wallet; the pool sentence quotes two of the block.
  const quoted = sentenceRates.slice(1).filter((rate) => poolRates.includes(rate));
  expect(quoted.length).toBeGreaterThanOrEqual(poolRates.length > 1 ? 2 : 0);

  // The 30 swaps of the demo wallet fit in about 1,600 px on a desktop.
  const list = await page.getByRole("region", { name: "Swaps", exact: true }).boundingBox();
  expect(list?.height ?? Infinity).toBeLessThanOrEqual(1700);
});

test("a row's exact values add up: the total is the price cost plus the network fee, and the bps follow from it", async ({
  page,
}) => {
  const wallet = recordedWallet();
  await page.goto(`/report/${wallet.address}`);

  await swapLines(page).first().getByRole("button").click();
  const first = page.locator('tr[id^="swap-detail-"] tbody tr').first();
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
  await openDetails(page);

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

  for (const title of ["Cost by pool", "Cost by token", "Cost by venue", "Cost by day (UTC)"]) {
    const sums = await openSourceChip(page.getByRole("region", { name: title }), "Sums of the priced swaps; prices");
    expect(sums).toContain("wallet trades + pool OHLCV + pools");
    expect(sums).toContain(recorded);
  }

  const swaps = page.getByRole("region", { name: "Swaps", exact: true });
  const swapFee = await openSourceChip(swaps, "Network fee");
  expect(swapFee).toContain("RPC getTransaction");
  expect(swapFee).toContain(recorded);
  await swapLines(page).first().getByRole("button").click();
  for (const header of [
    "Fill price (sold per bought)",
    "Market price used (USD)",
    "Network fee (USD)",
    "Cost (USD, bps)",
  ]) {
    await expect(swaps.getByRole("columnheader", { name: header }).first()).toBeVisible();
  }
  const first = page.locator('tr[id^="swap-detail-"]').first();
  await expect(first.getByText(/^(Thin|Not thin|Liquidity unknown)$/).first()).toBeVisible();
  await expect(
    first.getByRole("link", { name: /open its candles and liquidity at GeckoTerminal/ }).first(),
  ).toHaveAttribute("href", /^https:\/\/www\.geckoterminal\.com\/solana\/pools\/\w+$/);

  const latency = page.getByRole("region", { name: "News before your swaps" });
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

  await openDetails(page);
  await expect(
    page.getByRole("status").filter({ hasText: "The network fees of 2 swaps are not in the total cost." }),
  ).toContainText("2 transactions were refused");
  const summaryFees = await openSourceChip(page.getByRole("region", { name: "What your swaps cost" }), "Network fees");
  expect(summaryFees).toContain("2 transactions not read (RPC limited)");
  const tableFee = await openSourceChip(page.getByRole("region", { name: "Swaps", exact: true }), "Network fee");
  expect(tableFee).toContain("2 transactions not read (RPC limited)");
  const news = await openSourceChip(page.getByRole("region", { name: "News before your swaps" }), "News");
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
    .getByRole("region", { name: /^This wallet (paid|beat)/ })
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

test("the report page with a key offers each example wallet as a card with the result recorded for it", async ({
  page,
}) => {
  await page.goto(`${SIGNING_URL}/report`);

  const cards = page
    .getByRole("list")
    .filter({ has: page.getByRole("link", { name: /swaps/ }) })
    .getByRole("link");
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThanOrEqual(2);
  for (const card of await cards.all()) {
    await expect(card).toContainText(/\$[\d,]+\.\d{2} on \d+ swaps?/);
    await expect(card).toHaveAttribute("href", /^\/report\/[1-9A-HJ-NP-Za-km-z]{32,44}$/);
  }
  await expect(
    page.getByText(/^Results are computed by this app from/).getByRole("link", { name: "CoinGecko" }),
  ).toBeVisible();
});
