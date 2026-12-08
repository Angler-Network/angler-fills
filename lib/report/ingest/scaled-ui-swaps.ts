import type { TokenChange } from "@/lib/solana/transaction-fee";
import { multiplierAt, type ScaledUi, toUiAmount, toUiPrice } from "@/lib/solana/scaled-ui";
import type Decimal from "decimal.js";
import { Money, parseDecimal } from "@/lib/money";
import type { MinuteCandle, Swap, SwapScaledUi } from "../types";

type ReportedUnit = "raw" | "ui" | "unknown";

/** Coingecko rounds amounts to the mint's decimals, so a match is within one base unit of each swap. */
function withinUnits(a: Decimal, b: Decimal, units: number, decimals: number): boolean {
  return a.minus(b).abs().lte(new Money(10).pow(-decimals).mul(units));
}

/**
 * Which unit Coingecko's amounts of a scaled token are in, from what the transaction did to the wallet's balance of it:
 * the swaps of one transaction add up to the wallet's balance change either as it is on-chain (raw) or times the
 * multiplier (the wallet's units). Both or neither matching is unknown.
 */
export function reportedUnit(
  swapsOfTransaction: readonly Swap[],
  mint: string,
  change: TokenChange | undefined,
  multiplier: string,
): ReportedUnit {
  if (change === undefined) return "unknown";
  const reported = swapsOfTransaction.reduce((sum, swap) => {
    const bought = swap.bought.address === mint ? parseDecimal(swap.bought.amount) : new Money(0);
    const sold = swap.sold.address === mint ? parseDecimal(swap.sold.amount) : new Money(0);
    return sum.plus(bought).minus(sold);
  }, new Money(0));
  const onChain = new Money(change.units.toString()).div(new Money(10).pow(change.decimals));
  const m = parseDecimal(multiplier);
  const allowed = swapsOfTransaction.length;
  const raw = withinUnits(reported, onChain, allowed, change.decimals);
  const ui = withinUnits(reported, onChain.mul(m), Math.ceil(allowed * m.toNumber()), change.decimals);
  if (raw === ui) return "unknown";
  return raw ? "raw" : "ui";
}

type ScaledMints = ReadonlyMap<string, ScaledUi>;

/** The mint of the swap's scaled token, when it has one. A swap between two scaled tokens keeps the sold side. */
function scaledMintOf(swap: Swap, scaled: ScaledMints): string | null {
  if (scaled.has(swap.sold.address)) return swap.sold.address;
  if (scaled.has(swap.bought.address)) return swap.bought.address;
  return null;
}

/**
 * The swaps with the amounts and prices of their scaled token in the wallet's units. USD values do not change: the
 * amount grows by the multiplier and the price falls by it. A swap whose multiplier is 1, or whose amounts the
 * transaction shows are already in the wallet's units, is left as it is. Where the transaction cannot tell, the amounts
 * are taken as raw and the swap says so.
 */
export function withScaledUi(
  swaps: readonly Swap[],
  changesByTransaction: ReadonlyMap<string, readonly TokenChange[]>,
  wallet: string,
  scaled: ScaledMints,
): Swap[] {
  const swapsOf = new Map<string, Swap[]>();
  for (const swap of swaps) swapsOf.set(swap.txSignature, [...(swapsOf.get(swap.txSignature) ?? []), swap]);
  return swaps.map((swap) => {
    const mint = scaledMintOf(swap, scaled);
    const config = mint === null ? undefined : scaled.get(mint);
    if (mint === null || config === undefined) return swap;
    const multiplier = multiplierAt(config, swap.timestamp);
    if (parseDecimal(multiplier).eq(1)) return swap;
    const change = changesByTransaction
      .get(swap.txSignature)
      ?.find((entry) => entry.owner === wallet && entry.mint === mint);
    const unit = reportedUnit(swapsOf.get(swap.txSignature) ?? [swap], mint, change, multiplier);
    const scaledUi: SwapScaledUi = {
      mint,
      multiplier,
      readAt: config.readAt,
      unit: unit === "raw" ? "converted" : unit === "ui" ? "already_ui" : "converted_assumed",
    };
    if (unit === "ui") return { ...swap, scaledUi };
    const soldIsScaled = swap.sold.address === mint;
    const boughtIsScaled = swap.bought.address === mint;
    return {
      ...swap,
      scaledUi,
      sold: soldIsScaled ? { ...swap.sold, amount: toUiAmount(swap.sold.amount, multiplier) } : swap.sold,
      bought: boughtIsScaled ? { ...swap.bought, amount: toUiAmount(swap.bought.amount, multiplier) } : swap.bought,
      executedSoldPriceUsd:
        soldIsScaled && swap.executedSoldPriceUsd !== null
          ? toUiPrice(swap.executedSoldPriceUsd, multiplier)
          : swap.executedSoldPriceUsd,
      executedBoughtPriceUsd:
        boughtIsScaled && swap.executedBoughtPriceUsd !== null
          ? toUiPrice(swap.executedBoughtPriceUsd, multiplier)
          : swap.executedBoughtPriceUsd,
    };
  });
}

/**
 * The candles of a converted swap's scaled token in the wallet's units: each candle's prices divided by the multiplier
 * in force in its own minute, so the market price stays the price of the same token the amount counts.
 */
export function candlesInUiUnits(candles: readonly MinuteCandle[], config: ScaledUi): MinuteCandle[] {
  return candles.map((candle) => {
    const multiplier = multiplierAt(config, candle.timestamp);
    return {
      timestamp: candle.timestamp,
      open: toUiPrice(candle.open, multiplier),
      high: toUiPrice(candle.high, multiplier),
      low: toUiPrice(candle.low, multiplier),
      close: toUiPrice(candle.close, multiplier),
    };
  });
}
