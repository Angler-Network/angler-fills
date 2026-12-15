import { expect, test } from "@playwright/test";
import { savePageScreenshot } from "../support/screenshot";

// No wallet extension is installed in the test browser: the connect dialog has nothing to list.
test("the connect dialog of a browser with no wallet keeps its text inside the box and links to the wallets", async ({
  page,
}) => {
  await page.goto("/headline");
  await page.getByRole("button", { name: "Connect wallet" }).click();
  const dialog = page.getByRole("dialog");
  const message = dialog.getByText(/^No Solana wallet found\./);
  await expect(message).toBeVisible();

  const box = await dialog.boundingBox();
  const text = await message.boundingBox();
  expect(box).not.toBeNull();
  expect(text).not.toBeNull();
  if (box === null || text === null) return;
  expect(text.x).toBeGreaterThanOrEqual(box.x);
  expect(text.x + text.width).toBeLessThanOrEqual(box.x + box.width);
  expect(text.height).toBeGreaterThan(20);

  for (const wallet of ["Phantom", "Solflare", "Backpack"]) {
    await expect(dialog.getByRole("link", { name: wallet })).toHaveAttribute("href", /^https:\/\//);
  }
  await savePageScreenshot(page, "wallet-missing");

  await dialog.getByRole("link", { name: "open the example report" }).click();
  await expect(page).toHaveURL(/\/report/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
