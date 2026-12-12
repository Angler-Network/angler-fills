import { expect, test } from "@playwright/test";

const TESTED = /^Tested on \d+ headlines? from /;

test("the address bar holds the rule that ran, and the link opens the same rule with the same totals", async ({
  page,
}) => {
  await page.goto("/headline");
  await page.getByLabel("Holding time (minutes)").fill("15");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(page.getByText(TESTED)).toBeVisible();
  await expect(page).toHaveURL(/[?&]holdingMinutes=15(&|$)/);
  const link = page.url();
  const totals = await page.getByRole("region", { name: "Totals" }).innerText();

  const other = await page.context().newPage();
  await other.goto(link);
  await expect(other.getByLabel("Holding time (minutes)")).toHaveValue("15");
  await expect(other.getByText(TESTED)).toBeVisible();
  await expect.poll(() => other.getByRole("region", { name: "Totals" }).innerText()).toBe(totals);
});

test("a link with an invalid rule runs the default rule and names the field", async ({ page }) => {
  await page.goto("/headline?minImportance=300");
  await expect(
    page.getByText("The link had an invalid rule: minimum importance. The default rule is shown."),
  ).toBeVisible();
  await expect(page.getByLabel("Minimum importance")).not.toHaveValue("300");
  await expect(page.getByText(TESTED)).toBeVisible();
});
