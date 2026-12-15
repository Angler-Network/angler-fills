import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { BPS, Dec, usdText } from "../support/decimal";
import { savePageScreenshot } from "../support/screenshot";

const ENV_EXAMPLE = readFileSync(path.join(process.cwd(), ".env.example"), "utf8");
/** The sample "Check one transaction" offers: a recorded swap of the demo wallet. */
const SAMPLE = /^REPORT_TX_DEMO_SAMPLE_SIGNATURE=(.+)$/m.exec(ENV_EXAMPLE)?.[1] ?? "";
const LAMPORTS_PER_SOL = 1_000_000_000;
const RELATIVE_TOLERANCE = new Dec("1e-10");

type Priced = {
  outcome: {
    kind: string;
    sold: { amount: string };
    bought: { amount: string };
    pricing: {
      status: string;
      soldBenchmark: { price: string };
      boughtBenchmark: { price: string };
      valueIn: string;
      valueOut: string;
      priceCost: string;
      totalCost: string;
      costBps: string;
      networkFee: { lamports: string; usd: string; solBenchmark: { price: string } };
    };
  };
};

/** A figure agrees with its redone value to the 12 significant digits the answer sends, measured against the largest operand. */
function agree(actual: string, expected: InstanceType<typeof Dec>, ...operands: string[]) {
  const scale = Dec.max(expected.abs(), ...operands.map((operand) => new Dec(operand).abs()));
  return new Dec(actual).minus(expected).abs().lte(scale.times(RELATIVE_TOLERANCE));
}

test("a pasted signature opens its swap, priced against the market at that minute, and every figure can be redone", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Check one transaction/ }).click();
  await expect(page).toHaveURL(/\/report\/tx$/);

  await page.getByLabel("Transaction signature").fill("not a signature");
  await page.getByRole("button", { name: "Check transaction" }).click();
  await expect(page.getByText("This is not a transaction signature.")).toBeVisible();

  await page.getByLabel("Transaction signature").fill(` ${SAMPLE} `);
  await page.getByRole("button", { name: "Check transaction" }).click();
  await expect(page).toHaveURL(new RegExp(`/report/tx/${SAMPLE}$`));
  await expect(page.getByRole("heading", { name: "Transaction report", level: 1 })).toBeVisible();
  await expect(page.getByText("Demo: recorded").first()).toBeVisible();

  const body = (await (await page.request.get(`/api/report/tx/${SAMPLE}`)).json()) as Priced;
  expect(body.outcome.kind).toBe("swap");
  const { sold, bought, pricing } = body.outcome;
  expect(pricing.status).toBe("priced");
  const { networkFee } = pricing;
  expect(agree(pricing.valueIn, new Dec(sold.amount).times(pricing.soldBenchmark.price))).toBe(true);
  expect(agree(pricing.valueOut, new Dec(bought.amount).times(pricing.boughtBenchmark.price))).toBe(true);
  const fee = new Dec(networkFee.lamports).div(LAMPORTS_PER_SOL).times(networkFee.solBenchmark.price);
  expect(agree(networkFee.usd, fee)).toBe(true);
  const total = new Dec(pricing.valueIn).minus(pricing.valueOut).plus(networkFee.usd);
  expect(agree(pricing.totalCost, total, pricing.valueIn)).toBe(true);
  expect(agree(pricing.costBps, new Dec(pricing.totalCost).div(pricing.valueIn).times(BPS))).toBe(true);

  const swapped = page.getByRole("region", { name: "What the signer swapped" });
  await expect(swapped).toContainText("Paid");
  await expect(swapped).toContainText("Received");
  await expect(swapped.getByRole("group", { name: "Source: Amounts and network fee" })).toBeVisible();
  const cost = page.getByRole("region", { name: "Cost against the market" });
  await expect(cost).toContainText(usdText(new Dec(pricing.totalCost)));
  await expect(cost.getByRole("group", { name: "Source: Market prices and pool liquidity" })).toBeVisible();
  await expect(cost.getByRole("link", { name: "CoinGecko" })).toBeVisible();
  await savePageScreenshot(page, "tx-report");
});

test("a signature with no recording says so, and the form offers the sample", async ({ page }) => {
  const unknown = SAMPLE.replace(/.$/, SAMPLE.endsWith("A") ? "B" : "A");
  await page.goto(`/report/tx/${unknown}`);
  await expect(page.getByText("Demo mode has no recording of this transaction.")).toBeVisible();
  await page.getByRole("link", { name: "Check another transaction" }).click();
  await page.getByRole("link", { name: "Try a sample" }).click();
  await expect(page).toHaveURL(new RegExp(`/report/tx/${SAMPLE}$`));
  await expect(page.getByRole("region", { name: "Cost against the market" })).toBeVisible();
});
