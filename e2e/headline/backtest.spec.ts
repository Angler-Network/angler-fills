import { expect, test, type Page } from "@playwright/test";
import { headlineRecordedAtText } from "../support/recorded";
import { openSourceChip } from "../support/source-chip";
import { savePageScreenshot } from "../support/screenshot";
import { openTrade, tradeLines, tradeTable } from "../support/trades";

const BACKTEST_ROUTE = "/api/headline/backtest";
/** Above every recorded news item, whatever the recording holds: the form's largest valid value is 100. */
const ABOVE_EVERY_ITEM = "99";

function waitForBacktest(page: Page) {
  return page.waitForResponse((response) => response.url().includes(BACKTEST_ROUTE));
}

test("Run backtest shows its result in view, says why a rule is empty, and the suggestion gives trades", async ({
  page,
}) => {
  await page.goto("/headline");
  const result = page.getByRole("region", { name: "Backtest result" });
  const run = page.getByRole("button", { name: "Run backtest" });

  await page.getByLabel("Minimum importance").fill(ABOVE_EVERY_ITEM);
  await run.click();

  await expect(result.getByRole("heading", { name: "Backtest result" })).toBeInViewport();
  await expect(result.getByRole("heading", { name: "Backtest result" })).toBeFocused();
  await expect(page.getByText(/^Last run \d\d:\d\d:\d\d UTC$/)).toBeVisible();
  await expect(result.getByRole("status")).toContainText(
    new RegExp(
      `None of the \\d+ items inside the candle span reaches importance ${ABOVE_EVERY_ITEM}\\. ` +
        "The highest is \\d+(\\.\\d+)?\\. A minimum of \\d+ gives \\d+ trades?\\.",
    ),
  );
  await expect(result.locator("tbody tr")).toHaveCount(0);

  const heading = result.getByRole("heading", { name: "Backtest result" });
  const rows = result.locator("tbody tr");

  // The suggestion was computed for the rule of the shown result: an edit made since does not change what it runs.
  const size = page.getByLabel("Size (USD)");
  const shownSize = await size.inputValue();
  await size.fill("5");

  // The click empties the result at once, so rows that show after the response belong to the new run.
  const [suggested] = await Promise.all([
    waitForBacktest(page),
    result.getByRole("button", { name: /^Use \d+$/ }).click(),
  ]);
  expect(new URL(suggested.url()).searchParams.get("sizeUsd")).toBe(shownSize);
  await expect(rows.first()).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();

  const [rerun] = await Promise.all([waitForBacktest(page), run.click()]);
  expect(rerun.url()).toContain(BACKTEST_ROUTE);
  await expect(rows.first()).toBeVisible();
  await expect(heading).toBeFocused();
});

const UTC_SECOND = /(\d{1,2} [A-Z][a-z]{2} \d{4}), (\d\d:\d\d:\d\d) UTC/;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MAX_GAP_SECONDS = 15 * SECONDS_PER_MINUTE;

function unixSeconds(text: string | null): number {
  const match = UTC_SECOND.exec(text ?? "");
  if (match?.[1] === undefined || match[2] === undefined) throw new Error(`No UTC time in "${text}".`);
  return Date.parse(`${match[1]} ${match[2]} UTC`) / MS_PER_SECOND;
}

test("a trade row links its article and shows the ingest time, an entry candle after it and an exit candle after the holding time", async ({
  page,
}) => {
  await page.goto("/headline");
  const holdingSeconds = Number(await page.getByLabel("Holding time (minutes)").inputValue()) * SECONDS_PER_MINUTE;
  await page.getByRole("button", { name: "Run backtest" }).click();

  await expect(tradeLines(page).first()).toBeVisible();
  const row = await openTrade(page);
  await expect(row).toBeVisible();

  const link = row.getByRole("link");
  await expect(link).toHaveAttribute("href", /^https?:\/\//);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(link).not.toBeEmpty();

  const ingested = unixSeconds(await row.getByText(/^Angler read it .* \(rounded up to the second\)$/).textContent());
  const entry = unixSeconds(await row.locator('[data-label="Entry candle (close, USD)"]').textContent());
  const exit = unixSeconds(await row.locator('[data-label="Exit candle (close, USD)"]').textContent());
  // Each candle is the first to open at or after its time, within the gap the env allows (MARKET_PRICE_MAX_GAP_MINUTES).
  expect(entry).toBeGreaterThanOrEqual(ingested);
  expect(entry - ingested).toBeLessThanOrEqual(MAX_GAP_SECONDS);
  // The holding time counts from the entry candle, which can open up to the gap after the ingest time.
  expect(exit).toBeGreaterThanOrEqual(entry + holdingSeconds);
  expect(exit - (entry + holdingSeconds)).toBeLessThanOrEqual(MAX_GAP_SECONDS);

  await row.getByText("Exact values").click();
  const exactIngest = row
    .getByText("Ingest time used, unix seconds, rounded up")
    .locator("xpath=following-sibling::dd");
  await expect(exactIngest).toHaveText(String(ingested));
  await savePageScreenshot(page, "headline-backtest");
});

test("a recorded token is one click away: nobody has to paste a mint", async ({ page }) => {
  await page.goto("/headline");
  const offered = page.getByRole("group", { name: "Tokens with headlines" });
  const buttons = offered.getByRole("button");
  await expect(buttons.first()).toBeVisible();
  // The counts on the chips and the histogram name their source and when they were read.
  await expect(page.getByRole("group", { name: "Source: Headline counts" })).toBeVisible();
  const last = buttons.last();
  const title = await last.locator("[title]").first().getAttribute("title");
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Token (mint address)")).toHaveValue(title?.split(" · ").at(-1) ?? "");
});

// The same page on a phone and on a desktop.
test("the headline screen says it shows a recording, and the result says where its figures come from and when", async ({
  page,
}, info) => {
  await page.goto("/headline");
  await expect(page.getByRole("heading", { name: "Headline orders", level: 1 })).toBeVisible();
  await expect(page.getByText("Demo: recorded", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Run backtest" }).click();
  const result = page.getByRole("region", { name: "Backtest result" });
  const recorded = `recorded ${headlineRecordedAtText()}`;
  const prices = await openSourceChip(result, "Prices, pool and liquidity");
  expect(prices).toContain("token pools + pool OHLCV");
  expect(prices).toContain(recorded);
  expect(prices).toContain("liquidity is today's value");
  await expect(result.getByRole("link", { name: "News by Angler" })).toBeVisible();
  const news = await openSourceChip(result, "News");
  expect(news).toContain("news /v1/news");
  expect(news).toContain(recorded);

  const trades = tradeTable(page);
  const line = tradeLines(page).first();
  if (info.project.name === "phone") {
    // On a phone a trade is a card of two lines: the headline, then its status, time, cost and net.
    await expect(line.getByText(/^Cost [\d.]+ bps$/)).toBeVisible();
  } else {
    for (const header of ["Read (UTC)", "Headline", "Entry to exit (USD)", "Gross", "Cost", "Net (USD)"]) {
      await expect(trades.getByRole("columnheader", { name: header, exact: true })).toBeVisible();
    }
  }
  // The status is in the first cell on a wide screen and on the card's second line on a phone: one of the two is drawn.
  await expect(
    line.getByText(/^(Taken|Blocked by cost|Blocked: no edge|Skipped, .+|No price)$/).filter({ visible: true }),
  ).toBeVisible();

  // An open trade names the inputs of its cost and where they were read, next to the figures.
  const detail = await openTrade(page);
  await expect(detail).toContainText(`today (${recorded})`);
  await expect(detail).toContainText(
    /close so far of the candle opening \d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d:\d\d UTC \(that minute may still be forming\)/,
  );
});

test("on a phone a trade is a card with no sideways scroll, and it opens to every number", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "the card layout is for small screens");
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  const line = tradeLines(page).first();
  await expect(line).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  const detail = await openTrade(page);
  for (const title of [
    "Entry candle (close, USD)",
    "Exit candle (close, USD)",
    "Gross (USD, % of size)",
    "Net (USD)",
  ]) {
    await expect(detail.locator(`[data-label="${title}"]`)).toBeVisible();
  }
});

test("the result shows the move of the price after a headline with its sample size, and an open trade shows its candles", async ({
  page,
}) => {
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  const result = page.getByRole("region", { name: "Backtest result" });
  await expect(result.getByText(/^Tested on \d+ headlines? from /)).toBeVisible();

  const study = result.getByRole("region", { name: "How far the price moved after a headline" });
  await expect(study.getByRole("img", { name: /^Median path of the price after \d+ headlines/ })).toBeVisible();
  await expect(study.getByText(/Your round trip costs [\d.]+% \([\d.]+ bps\) at \$1,000\./)).toBeVisible();
  await expect(study.getByText(/n = \d+/).first()).toBeVisible();

  // The same headlines with the entry later: the toggle switches the large median between the two entries.
  const late = result.getByRole("region", { name: /^If the entry had been \d+ minutes later$/ });
  await expect(late.getByText("Gross · historical · 0 executed", { exact: true })).toBeVisible();
  await expect(late.getByText(/^\S+: \d+ of \d+ headlines compared$/)).toBeVisible();
  const entry = late.getByRole("group", { name: "Entry" });
  await expect(entry.getByRole("button", { name: "First eligible close" })).toHaveAttribute("aria-pressed", "true");
  await expect(
    late.getByText(
      /^Angler read the news a median [\d.]+ s before the first eligible close \(longest \d+ s, \d+ headlines?\)\.$/,
    ),
  ).toBeVisible();
  const later = entry.getByRole("button", { name: /^\+\d+ min$/ });
  const median = late.locator("dd").first();
  const firstClose = (await median.textContent()) ?? "";
  await later.click();
  await expect(later).toHaveAttribute("aria-pressed", "true");
  await expect(median).not.toHaveText(firstClose);
  const received = result.getByRole("region", { name: /^Received within/ });
  const kept = received.getByText(/^\d+ of \d+ headlines?(, any lag| received within .+)$/);
  await expect(kept).toHaveText(/, any lag$/);
  const anyText = await kept.textContent();
  await received.getByRole("button", { name: "60 s" }).click();
  await expect(kept).toHaveText(/ received within 60 s$/);
  const [within, all] = ((await kept.textContent()) ?? "").match(/\d+/g)?.map(Number) ?? [];
  expect(within).toBeLessThan(all ?? 0);
  expect(anyText).toContain(`of ${all}`);

  // Leaving the domain with the most headlines out leaves fewer of them than the whole sample.
  const publisher = result.getByRole("region", { name: "Remove one publisher" });
  const left = publisher.getByText(/^\d+ of \d+ headlines? left$/);
  await expect(left).toHaveText(/^(\d+) of \1 headlines? left$/);
  await publisher.getByLabel("Leave out one domain").selectOption({ index: 1 });
  await expect(left).not.toHaveText(/^(\d+) of \1 headlines? left$/);

  const row = await openTrade(page);
  await expect(row.getByRole("img", { name: /^Minute candles from \d\d:\d\d to \d\d:\d\d UTC/ })).toBeVisible();
});
