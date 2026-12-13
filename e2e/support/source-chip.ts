import type { Locator, Page } from "@playwright/test";

/**
 * Opens the source chip of a block, reads the chip and the full source text it opens (drawn on the page's body, so no
 * card clips it), and closes it: an open one covers its neighbours.
 */
export async function openSourceChip(scope: Locator | Page, subject: string): Promise<string> {
  const chip = scope.getByRole("group", { name: `Source: ${subject}`, exact: true });
  const button = chip.getByRole("button");
  await button.click();
  const panelId = await button.getAttribute("aria-controls");
  const page = "page" in scope ? scope.page() : scope;
  const panel = page.locator(`[id="${panelId ?? ""}"]`);
  const text = `${await chip.innerText()}\n${await panel.innerText()}`;
  await button.press("Escape");
  return text;
}
