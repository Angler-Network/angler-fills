import type Decimal from "decimal.js";
import { z } from "zod";
import { Money, parseDecimal, parsePositiveDecimal } from "@/lib/shared/money";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { multiplierAt, scaledUiViewSchema, toUiPrice } from "./scaled-ui";

/** The unit of a Coingecko price of a scaled token, decided against the price per raw token of a Jupiter quote. */
type PriceUnit = "raw" | "wallet" | "ambiguous" | "not_decided";

/**
 * Coingecko prices a scaled token per raw token in some pools and per wallet token in others. A price near the
 * anchor (the price per raw token) is raw; a price near the anchor divided by the multiplier is the wallet's.
 * `ambiguous`: both are within the tolerance, which happens when the multiplier is near 1 (the units differ by less
 * than the noise between pools). `not_decided`: neither is, or an input is not a positive number.
 */
export function classifyPriceUnit(
  price: string,
  rawAnchor: string,
  multiplier: string,
  tolerancePercent: number,
): PriceUnit {
  let ratio;
  try {
    ratio = parsePositiveDecimal(price).div(parsePositiveDecimal(rawAnchor));
  } catch {
    return "not_decided";
  }
  const limit = new Money(1).plus(new Money(tolerancePercent).div(100));
  const near = (value: Decimal) => value.lte(limit) && value.gte(new Money(1).div(limit));
  const isRaw = near(ratio);
  const isWallet = near(ratio.mul(parsePositiveDecimal(multiplier)));
  if (isRaw && isWallet) return "ambiguous";
  if (!isRaw && !isWallet) return "not_decided";
  return isRaw ? "raw" : "wallet";
}

const GAP_PLACES = 1;
const PERCENT = 100;

/** How far apart the two units are, in percent: the most a price in the wrong unit can be off. 1.0261 gives 2.6. */
export function unitGapPercent(multiplier: string): string {
  const m = parsePositiveDecimal(multiplier);
  const larger = m.gte(1) ? m : new Money(1).div(m);
  return larger.minus(1).mul(PERCENT).toDecimalPlaces(GAP_PLACES).toString();
}

/** What was decided for the prices of one pool or one token, and the multiplier behind it. */
export const priceScaledUiSchema = z.object({
  mint: z.string(),
  /**
   * `converted`: Coingecko's price was per raw token and is shown per wallet token (price / multiplier).
   * `already_wallet`: it was per wallet token already, so nothing was changed.
   * `ambiguous`: both units are within the tolerance (a multiplier near 1), so the price is as Coingecko reports it
   * and can be off by up to the gap between the units.
   * `not_decided`: no quote price to compare with, or the price is near neither unit: as Coingecko reports it.
   * `changes_in_span`: the multiplier changes inside the candle span, so the candles are as Coingecko reports them: a
   * converted series would show a step that is not a price move.
   */
  unit: z.enum(["converted", "already_wallet", "ambiguous", "not_decided", "changes_in_span"]),
  config: scaledUiViewSchema,
});

export type PriceScaledUi = z.infer<typeof priceScaledUiSchema>;

/** A scaled token's extension and the price per raw token that anchors the unit of its prices. Null anchor: no quote could be had. */
export type PoolPricing = { scaledUi: z.infer<typeof scaledUiViewSchema>; rawPriceUsd: string | null };

/** The unit decision of one price: what to show, and what to say about it. Null when the multiplier is 1 and nothing differs. */
export function decidePriceUnit(
  mint: string,
  price: string | null,
  pricing: PoolPricing,
  tolerancePercent: number,
  nowSeconds: number,
): { scaledUi: PriceScaledUi; price: string | null } | null {
  const multiplier = multiplierAt(pricing.scaledUi, nowSeconds);
  if (parseDecimal(multiplier).eq(1)) return null;
  const unit: PriceUnit =
    price === null || pricing.rawPriceUsd === null
      ? "not_decided"
      : classifyPriceUnit(price, pricing.rawPriceUsd, multiplier, tolerancePercent);
  const config = pricing.scaledUi;
  if (unit === "raw")
    return { scaledUi: { mint, unit: "converted", config }, price: toUiPrice(price ?? "0", multiplier) };
  return { scaledUi: { mint, unit: unit === "wallet" ? "already_wallet" : unit, config }, price };
}

function sourceText(scaledUi: PriceScaledUi): { multiplier: string; source: string } {
  const { config } = scaledUi;
  const multiplier = multiplierAt(config, Date.parse(config.readAt) / MS_PER_SECOND);
  const source = `multiplier ${multiplier} from the mint's scaledUiAmountConfig, read ${config.readAt.slice(0, 19)} UTC`;
  return { multiplier, source };
}

/** One line for the screen: the multiplier, what was done with Coingecko's prices and where the multiplier comes from. */
export function priceUnitText(scaledUi: PriceScaledUi, symbol: string): string {
  const { multiplier, source } = sourceText(scaledUi);
  switch (scaledUi.unit) {
    case "converted":
      return `Prices per ${symbol} in wallet units: Coingecko's raw price divided by the ${source}.`;
    case "already_wallet":
      return `Coingecko already prices this in wallet units (${source}).`;
    case "changes_in_span":
      return `The multiplier changes inside the span shown (${source}): the prices are as Coingecko reports them, per raw or per wallet token.`;
    case "ambiguous":
      return `Unit not decided: the multiplier is so near 1 that the two units differ by up to ${unitGapPercent(multiplier)}%, less than the noise between pools. Coingecko's price is shown as it is (${source}).`;
    case "not_decided":
      return `Unit not decided: Coingecko's price is shown as it is, per raw or per wallet token (${source}).`;
  }
}

/** The line under the cost of a trade: which unit Coingecko prices the token in, and how the quote's raw amount was priced. */
export function tradePriceUnitText(scaledUi: PriceScaledUi, symbol: string): string {
  const { multiplier } = sourceText(scaledUi);
  switch (scaledUi.unit) {
    case "already_wallet":
      return `Coingecko prices ${symbol} per wallet token. The quote's raw amount is priced at that price times the multiplier ${multiplier}.`;
    case "converted":
      return `Coingecko prices ${symbol} per raw token, as the quote counts it (the wallet shows raw amount times ${multiplier}).`;
    case "ambiguous":
      return `${symbol}: the unit of its price is unclear, so the cost can be off by up to ${unitGapPercent(multiplier)}%.`;
    case "not_decided":
    case "changes_in_span":
      return `${priceUnitText(scaledUi, symbol)} The cost cannot be priced.`;
  }
}
