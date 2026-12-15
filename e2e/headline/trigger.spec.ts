import { expect, test } from "@playwright/test";
import { openArmCard } from "../support/arm-card";
import { fakeEdge } from "../support/edge";
import { fakeQuotes, SMALL_IMPACT } from "../support/jupiter";
import { openTrade, tradeLines } from "../support/trades";

const COST_BPS = 10;

test("one click sets a size the guard calls thin, and the replay of a headline is then blocked with its numbers", async ({
  page,
}) => {
  await fakeEdge(page);
  await fakeQuotes(page, COST_BPS, SMALL_IMPACT);
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(tradeLines(page).first()).toBeVisible();

  await openArmCard(page);
  await page.getByRole("button", { name: "Replay a recorded headline" }).click();
  await expect(page.getByRole("region", { name: /^Replay:/ }).getByText(/^(✓ Allowed|Blocked):/)).toBeVisible();

  await openArmCard(page);
  const size = page.getByLabel("Size (USD)");
  const before = await size.inputValue();
  await page.getByRole("button", { name: "Try a size that blocks" }).click();
  await expect(size).not.toHaveValue(before);
  await expect(tradeLines(page).first()).toBeVisible();
  // The replay was checked at the old size: it goes, and never shows the new size over the old cost.
  await expect(page.getByRole("region", { name: /^Replay:/ })).toBeHidden();

  await openArmCard(page);
  await page.getByRole("button", { name: "Replay a recorded headline" }).click();
  const trigger = page.getByRole("region", { name: /^Replay:/ });
  await expect(
    trigger.getByText(
      /^Blocked: your trade is [\d.]+% of (?!the pool,).+, at or above the [\d.]+% thin-liquidity share/,
    ),
  ).toBeVisible();
  await expect(trigger.getByText("Nothing is signed.")).toBeVisible();
});

test("a trade row replays its own headline now, with no wallet and nothing sent", async ({ page }) => {
  await fakeEdge(page);
  await fakeQuotes(page, COST_BPS, SMALL_IMPACT);
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(tradeLines(page).first()).toBeVisible();

  const row = await openTrade(page);
  await row.getByRole("button", { name: "Replay this headline now" }).click();
  const trigger = page.getByRole("region", { name: /^Replay:/ });
  await expect(trigger.getByText("Replay. Nothing is sent.")).toBeVisible();
  await expect(trigger.getByText(/^Importance \d+\. Angler read it /)).toBeVisible();
  await expect(trigger.getByText(/^(✓ Allowed|Blocked):/)).toBeVisible();
});

test("on a phone the arm card is a sheet behind a sticky button, and it closes when a replay starts", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The sheet is for a phone.");
  await fakeEdge(page);
  await fakeQuotes(page, COST_BPS, SMALL_IMPACT);
  await page.goto("/headline");
  const replay = page.getByRole("button", { name: "Replay a recorded headline" });
  await expect(replay).toBeHidden();

  await page.getByRole("button", { name: "Replay a headline", exact: true }).click();
  await expect(replay).toBeVisible();
  await replay.click();
  await expect(page.getByRole("region", { name: /^Replay:/ })).toBeVisible();
  await expect(replay).toBeHidden();
});
