import type { Locator, Page } from "@playwright/test";

/** Opens the source chip of a block, reads the full source text it holds, and closes it: an open one covers its neighbours. */
export async function openSourceChip(scope: Locator | Page, subject: string): Promise<string> {
  const chip = scope.getByRole("group", { name: `Source: ${subject}`, exact: true });
  await chip.getByRole("button").click();
  const text = await chip.innerText();
  await chip.getByRole("button").press("Escape");
  return text;
}
