import { expect, test } from "@playwright/test";
import { fakeQuotes, SMALL_IMPACT } from "./support/jupiter";
import { savePageScreenshot } from "./support/screenshot";

const COST_BPS = 10;
/** 5% of price impact: 500 bps against the rule's limit of 50. */
const LARGE_IMPACT = "0.05";

test("the arm panel says nothing runs when the tab is closed and that demo mode only replays", async ({ page }) => {
  await page.goto("/headline");
  const panel = page.getByRole("region", { name: "Arm this rule" });

  await expect(panel.getByText("Nothing runs when this tab is closed.")).toBeVisible();
  await expect(panel.getByText(/^Demo mode does not poll live news\./)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Arm", exact: true })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Replay a recorded headline" })).toBeEnabled();
});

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
    reason: /The quote's own price impact for the entry is 500\.0 bps, above the limit of 50\.0 bps\./,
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
    if ("reason" in rest) await expect(trigger.getByText(rest.reason)).toBeVisible();
    await expect(trigger.getByRole("link").first()).toHaveAttribute("href", /^https?:\/\//);
    await expect(trigger.getByText("Estimated cost against the limit")).toBeVisible();
    await savePageScreenshot(page, `headline-replay-${impact === SMALL_IMPACT ? "allowed" : "blocked"}`);
  });
}
