import { expect, test } from "@playwright/test";
import { recordedWallet } from "../support/recorded";

test("the backtest links its figures as JSON, and the link answers the rule that ran", async ({ page, request }) => {
  await page.goto("/headline");
  await page.getByRole("button", { name: "Run backtest" }).click();
  const link = page.getByRole("link", { name: "Open the backtest as JSON, in a new tab" });
  await expect(link).toBeVisible();
  const href = (await link.getAttribute("href")) ?? "";
  const answer = await request.get(href);
  expect(answer.status()).toBe(200);
  const body = (await answer.json()) as {
    result: { rule: { token: string; minImportance: number } };
    provenance: { source: string };
  };
  expect(new URL(href, "http://x").searchParams.get("token")).toBe(body.result.rule.token);
  expect(body.provenance.source).toMatch(/\S/);
});

test("the report links its figures as JSON, and the link answers the wallet on screen", async ({ page, request }) => {
  const { address } = recordedWallet();
  await page.goto(`/report/${address}`);
  const link = page.getByRole("link", { name: "Open the report as JSON, in a new tab" });
  await expect(link).toHaveAttribute("href", `/api/report/${address}`);
  const body = (await (await request.get(`/api/report/${address}`)).json()) as {
    wallet: string;
    totals: { overall: { swaps: number } };
  };
  expect(body.wallet).toBe(address);
  await expect(page.getByText(new RegExp(`${body.totals.overall.swaps} swaps`)).first()).toBeVisible();
});
