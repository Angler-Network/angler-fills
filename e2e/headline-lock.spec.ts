import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";

test("the result shows the exact rule text and its hash, and the text hashes to it", async ({ page }) => {
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  await expect(page.getByText(/^Tested on \d+ headlines? from /)).toBeVisible();
  // Demo mode writes no memo: it says so, and shows what a live run would lock.
  await expect(page.getByText("Rule not locked", { exact: true })).toBeVisible();
  await page.getByText("Check the hash yourself").click();
  const document = await page.locator("code").first().innerText();
  const shown = (await page.getByText(/^sha256 [0-9a-f]{64}$/).innerText()).replace("sha256 ", "");
  expect(createHash("sha256").update(document, "utf8").digest("hex")).toBe(shown);
  expect(JSON.parse(document)).toMatchObject({ v: 1, rule: { minImportance: expect.any(Number) }, windowDays: 180 });
});
