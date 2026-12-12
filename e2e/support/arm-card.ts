import type { Page } from "@playwright/test";

/** On a phone the arm card is a sheet behind a sticky button: open it. On a wider screen the card is on the page already. */
export async function openArmCard(page: Page): Promise<void> {
  const sticky = page.getByRole("button", { name: /^(Replay a headline|Arm this rule|Armed: open the arm card)$/ });
  if (await sticky.isVisible()) await sticky.click();
}

/** Closes the sheet on a phone, so the rest of the page can be reached again. On a wider screen there is nothing to close. */
export async function closeArmCard(page: Page): Promise<void> {
  const close = page.getByRole("button", { name: "Close", exact: true });
  if (await close.isVisible()) await close.click();
}
