import { expect, test } from "@playwright/test";
import { fakeQuotes, SMALL_IMPACT } from "./support/jupiter";
import { openSourceChip } from "./support/source-chip";
import { savePageScreenshot } from "./support/screenshot";

const COST_BPS = 10;
/** 5% of price impact: 500 bps against the rule's limit of 50. */
const LARGE_IMPACT = "0.05";

const replays = [
  {
    name: "a quote with a small price impact is allowed, and demo mode asks no wallet",
    impact: SMALL_IMPACT,
    verdict: "The guard allows this trade. Demo mode: the wallet is not asked and nothing is signed.",
  },
  {
    name: "a quote with a large price impact is blocked, with the two numbers compared",
    impact: LARGE_IMPACT,
    verdict: "Blocked by the guard. Nothing is signed.",
    reason: /The quote's own price impact for the entry is 5\.00% \(500 bps\), above the limit of 0\.50% \(50 bps\)\./,
  },
] as const;

for (const { name, impact, verdict, ...rest } of replays) {
  test(`replaying a recorded headline: ${name}`, async ({ page }) => {
    await fakeQuotes(page, COST_BPS, impact);
    await page.goto("/headline");
    await page.getByRole("button", { name: "Run backtest" }).click();
    await page.getByRole("button", { name: "Replay a recorded headline" }).click();

    const trigger = page.getByRole("region", { name: /^Trigger:/ });
    await expect(trigger.getByText(verdict)).toBeVisible();
    await expect(trigger.getByRole("heading", { name: /^Trigger:/ })).toBeInViewport();
    if ("reason" in rest) await expect(trigger.getByText(rest.reason)).toBeVisible();
    await expect(trigger.getByRole("link").first()).toHaveAttribute("href", /^https?:\/\//);
    await expect(trigger.getByText("Estimated cost against the limit")).toBeVisible();
    await expect(trigger.getByText(/^Guard (allows|blocks)$/)).toBeVisible();
    expect(await openSourceChip(trigger, "Guard inputs")).toMatch(/token pools( \+ token prices)?\s[\s\S]*recorded /);
    expect(await openSourceChip(trigger, "Quote")).toMatch(
      /Jupiter · swap API \/quote[\s\S]*read \d\d:\d\d:\d\d UTC \(\d+ s ago\)/,
    );
    await expect(trigger.getByText(/^Pool liquidity \(CoinGecko token pools, today's value\)$/)).toBeVisible();
    await savePageScreenshot(page, `headline-replay-${impact === SMALL_IMPACT ? "allowed" : "blocked"}`);
  });
}
