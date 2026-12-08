import { type Page, test } from "@playwright/test";

/** Saves a full-page screenshot to screenshots/<project>/<name>.png, which CI uploads whether the run passes or not. */
export async function savePageScreenshot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `screenshots/${test.info().project.name}/${name}.png`, fullPage: true });
}
