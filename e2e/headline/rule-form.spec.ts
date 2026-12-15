import { expect, test } from "@playwright/test";
import { closeArmCard, openArmCard } from "../support/arm-card";
import { USDC_MINT } from "../support/recorded";

const RANGE_ABOVE_NOTHING = "Enter a whole number from 0 to 100";

test("the rule reads as a sentence with the token as a chip, and the chips of tokens show their headlines", async ({
  page,
}) => {
  await page.goto("/headline");
  const form = page.getByRole("form", { name: "Headline order rule" });

  await expect(form.getByText("When", { exact: true })).toBeVisible();
  await expect(form.getByText("news scores", { exact: true })).toBeVisible();
  await expect(form.locator("span[title]").first()).toHaveAttribute(
    "title",
    /^JUP · .+ · [1-9A-HJ-NP-Za-km-z]{32,44}$/,
  );
  const offered = form.getByRole("group", { name: "Tokens with headlines" });
  await expect(
    offered.getByRole("button", { name: /^JUP \d+ headlines?( at importance \d+ or more)?$/ }),
  ).toBeVisible();
  await expect(offered.getByRole("button", { name: /^USD[CT]/ })).toHaveCount(0);
  const bars = form.getByRole("group", { name: /^Headlines of JUP by importance, last \d+ days/ });
  await expect(bars.getByRole("button")).toHaveCount(10);
  await expect(bars.getByRole("button", { name: /^20 to 29: \d+ headlines?\. Set the minimum to 20$/ })).toBeVisible();
});

test("a bar of the histogram sets the minimum, and the line says how many headlines the rule keeps", async ({
  page,
}) => {
  await page.goto("/headline");
  const form = page.getByRole("form", { name: "Headline order rule" });
  const bars = form.getByRole("group", { name: /^Headlines of JUP by importance/ });
  await bars.getByRole("button", { name: /Set the minimum to 30$/ }).click();
  await expect(page.getByLabel("Minimum importance")).toHaveValue("30");
  const kept = form.getByText(/^Your rule: \d+ headlines? at importance 30 or more, of \d+\./);
  await expect(kept).toBeVisible();
  await page.getByLabel("Importance slider").fill("20");
  await expect(form.getByText(/^Your rule: \d+ headlines? at importance 20 or more, of \d+\./)).toBeVisible();
});

test("the importance slider and its field are one value", async ({ page }) => {
  await page.goto("/headline");
  const field = page.getByLabel("Minimum importance");
  await page.getByLabel("Importance slider").fill("45");
  await expect(field).toHaveValue("45");
  await field.fill("60");
  await expect(page.getByLabel("Importance slider")).toHaveValue("60");
});

for (const bad of ["abc", "-5", "101"]) {
  test(`${JSON.stringify(bad)} in a rule field says what to enter under the field and turns Run backtest off`, async ({
    page,
  }) => {
    await page.goto("/headline");
    await page.getByLabel("Minimum importance").fill(bad);
    await expect(page.getByText(RANGE_ABOVE_NOTHING)).toBeVisible();
    await expect(page.getByRole("button", { name: "Run backtest" })).toBeDisabled();
  });
}

test("a token with no recorded news says so and offers the tokens that have some", async ({ page }) => {
  await page.goto(`/headline?token=${USDC_MINT}`);
  const form = page.getByRole("form", { name: "Headline order rule" });
  await expect(form.getByText(/^The demo has no recorded news for this token\./)).toBeVisible();
  const offered = form.getByRole("group", { name: "Tokens with headlines" });
  await expect(offered.getByRole("button").first()).toBeVisible();
  await offered.getByRole("button", { name: /^JUP \d+ headlines?( at importance \d+ or more)?$/ }).click();
  await expect(form.getByText(/^The demo has no recorded news for this token\./)).toHaveCount(0);
});

test("a sell rule is tested and not armed, and a keyword no headline holds says so", async ({ page }) => {
  await page.goto("/headline");
  await page.getByRole("radio", { name: "sell" }).click();
  await page.getByRole("button", { name: "Run backtest" }).click();
  const result = page.getByRole("region", { name: "Backtest result" });
  await expect(result.locator("tbody tr").first()).toBeVisible();
  await openArmCard(page);
  await expect(page.getByText(/^A sell rule is tested here, not armed/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Replay a recorded headline" })).toBeDisabled();
  await closeArmCard(page);

  await page.getByLabel("Headline contains (optional)").fill("zzzznoheadlineholdsthis");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(result.getByText(/none holds "zzzznoheadlineholdsthis" in its headline/)).toBeVisible();
});
