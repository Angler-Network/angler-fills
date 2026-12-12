import { expect, test } from "@playwright/test";
import { fakeQuotes, SMALL_IMPACT } from "./support/jupiter";
import { openArmCard } from "./support/arm-card";
import { openSourceChip } from "./support/source-chip";
import { savePageScreenshot } from "./support/screenshot";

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
    verdict: /^Blocked: the quote's price impact of 5\.00% \(500 bps\) is above your 1\.00% \(100 bps\) limit\./,
    note: "Nothing is signed.",
    reason: /The quote's own price impact for the entry is 5\.00% \(500 bps\), above the limit of 1\.00% \(100 bps\)\./,
  },
] as const;

for (const { name, impact, verdict, note, ...rest } of replays) {
  test(`replaying a recorded headline: ${name}`, async ({ page }) => {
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
      /Jupiter · swap API \/quote[\s\S]*read \d\d:\d\d:\d\d UTC \(\d+ s ago\)/,
    );
    await expect(trigger.getByText(/^Pool liquidity \(CoinGecko token pools, today's value\)$/)).toBeVisible();
    await savePageScreenshot(page, `headline-replay-${impact === SMALL_IMPACT ? "allowed" : "blocked"}`);
  });
}
