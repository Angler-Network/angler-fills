import { expect, test } from "@playwright/test";
import { fakeEdge } from "../support/edge";
import { fakeQuotes, SMALL_IMPACT } from "../support/jupiter";
import { openArmCard } from "../support/arm-card";
import { openSourceChip } from "../support/source-chip";
import { savePageScreenshot } from "../support/screenshot";

const COST_BPS = 10;
/** 5% of price impact: 500 bps against the rule's limit of 100. */
const LARGE_IMPACT = "0.05";

const replays = [
  {
    name: "a quote with a small price impact is allowed, and demo mode asks no wallet",
    impact: SMALL_IMPACT,
    verdict: /^✓ Allowed: estimated cost [\d.]+% \([\d.]+ bps\) is under your 1\.00% \(100 bps\) limit\.$/,
    note: "Demo mode: the wallet is not asked and nothing is signed.",
  },
  {
    name: "a quote with a large price impact is blocked, with the two numbers compared",
    impact: LARGE_IMPACT,
    // The quote's impact is also the estimate's, so the cost of both swaps is the first reason.
    // Both swaps at 5% impact and 10 bps of pool fees each way: against the arrival mid each keeps 0.95 x 0.999 of
    // its size, 5.095%, so the two cost 10.19%.
    verdict: /^Blocked: estimated cost 10\.1\d% \(1,?01\d(\.\d)? bps\) is above your 1\.00% \(100 bps\) limit\./,
    note: "Nothing is signed.",
    reason: /The quote's own price impact for the entry is 5\.00% \(500 bps\), above the limit of 1\.00% \(100 bps\)\./,
  },
] as const;

for (const { name, impact, verdict, note, ...rest } of replays) {
  test(`replaying a recorded headline: ${name}`, async ({ page }) => {
    await fakeEdge(page);
    await fakeQuotes(page, COST_BPS, impact);
    await page.goto("/headline");
    await page.getByRole("button", { name: "Run backtest" }).click();
    // The backtest scrolls its result into view when it settles: replay after that, or the two scrolls race.
    await expect(page.getByText(/^Tested on \d+ headlines? from /)).toBeVisible();
    await openArmCard(page);
    await page.getByRole("button", { name: "Replay a recorded headline" }).click();

    const trigger = page.getByRole("region", { name: /^Replay:/ });
    await expect(trigger.getByText(verdict)).toBeVisible();
    await expect(trigger.getByText(note)).toBeVisible();
    await expect(trigger.getByText("Replay. Nothing is sent.")).toBeVisible();
    await expect(trigger.getByRole("heading", { name: /^Replay:/ })).toBeInViewport();
    await trigger.getByText("The inputs of the decision").click();
    if ("reason" in rest) await expect(trigger.getByText(rest.reason)).toBeVisible();
    await expect(trigger.getByRole("link").first()).toHaveAttribute("href", /^https?:\/\//);
    await expect(trigger.getByText("Estimated cost against the limit")).toBeVisible();
    expect(await openSourceChip(trigger, "Guard inputs")).toMatch(/token pools( \+ token prices)?\s[\s\S]*recorded /);
    expect(await openSourceChip(trigger, "Quote")).toMatch(
      /Jupiter · swap API \/quote[\s\S]*read \d\d:\d\d:\d\d UTC \(\d+s ago\)/,
    );
    // The liquidity row names the pool the guard measured on, the backtest's cost pool.
    await expect(trigger.getByText(/^Liquidity of .+ \(CoinGecko token pools, today's value\)$/)).toBeVisible();
    await savePageScreenshot(page, `headline-replay-${impact === SMALL_IMPACT ? "allowed" : "blocked"}`);
  });
}

test("the default rule has no edge: the totals and the replay say so, with the median move and the cost", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS, SMALL_IMPACT);
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(page.getByText(/^Tested on \d+ headlines? from /)).toBeVisible();
  const totals = page.getByRole("region", { name: "Totals" });
  await expect(totals.getByText(/^The guard blocks every trade of this rule\./)).toBeVisible();
  await expect(totals.getByText(/^Without the check, the \d+ blocked trades would have netted /)).toBeVisible();

  await openArmCard(page);
  await expect(page.getByText(/^The guard will block every trigger of this rule\./)).toBeVisible();
  await page.getByRole("button", { name: "Replay a recorded headline" }).click();
  await expect(
    page
      .getByRole("region", { name: /^Replay:/ })
      .getByText(
        /^Blocked: no edge\. Cost [\d.]+ bps is above the median move of −?[\d.]+ bps after 60 min \(n = \d+\)\.$/,
      ),
  ).toBeVisible();
});

test("a replay shows its timeline from the publisher's time, and a moment that did not happen says it was not recorded", async ({
  page,
}) => {
  await fakeQuotes(page, COST_BPS, SMALL_IMPACT);
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(page.getByText(/^Tested on \d+ headlines? from /)).toBeVisible();
  await openArmCard(page);
  await page.getByRole("button", { name: "Replay a recorded headline" }).click();
  const timeline = page.getByRole("region", { name: "From the headline to the order" });
  await expect(timeline.getByText(/^Matched .+ after Angler received the item/)).toBeVisible();
  const steps = timeline.getByRole("list", { name: "From the headline to the order" }).getByRole("listitem");
  await expect(steps).toHaveCount(5);
  await expect(steps.nth(3)).toContainText(/Sent\s*not recorded/);
  await expect(steps.nth(4)).toContainText(/Landed\s*not recorded/);
});
