import type { MinuteCandle } from "@/lib/shared/market/candle";
import type { TokenChange } from "@/lib/solana/network-fee-read";
import { multiplierAt, multiplierBasis, type ScaledUi, toUiAmount, toUiPrice } from "@/lib/solana/scaled-ui";
import type { ScaledMints } from "./scaled-mints";
import type Decimal from "decimal.js";
import { Money, parseDecimal } from "@/lib/shared/money";
import type { Swap, SwapScaledUi } from "../types";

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

type SideKey = "sold" | "bought";

/** The two sides of a swap with their mint's entry, converted or not. */
function convertSide(swap: Swap, side: SideKey, entry: SwapScaledUi): Swap {
  if (entry.unit === "not_read" || entry.unit === "already_ui") return swap;
  const priceKey = side === "sold" ? "executedSoldPriceUsd" : "executedBoughtPriceUsd";
  const price = swap[priceKey];
  return {
    ...swap,
    [side]: { ...swap[side], amount: toUiAmount(swap[side].amount, entry.multiplier) },
    [priceKey]: price === null ? null : toUiPrice(price, entry.multiplier),
  };
}

/** What happened to one scaled token of a swap: its unit, the multiplier and whether the mint's history backs it. */
function entryFor(
  swap: Swap,
  mint: string,
  mints: ScaledMints,
  swapsOfTransaction: readonly Swap[],
  changes: readonly TokenChange[],
  wallet: string,
): SwapScaledUi | null {
  if (mints.notRead.has(mint)) return { mint, unit: "not_read" };
  const config = mints.scaled.get(mint);
  if (config === undefined) return null;
  const multiplier = multiplierAt(config, swap.timestamp);
  if (parseDecimal(multiplier).eq(1)) return null;
  const change = changes.find((entry) => entry.owner === wallet && entry.mint === mint);
  const unit = reportedUnit(swapsOfTransaction, mint, change, multiplier);
  return {
    mint,
    multiplier,
    readAt: config.readAt,
    basis: multiplierBasis(config, swap.timestamp),
    unit: unit === "raw" ? "converted" : unit === "ui" ? "already_ui" : "converted_assumed",
  };
}

/**
 * The swaps with the amounts and prices of each scaled token in the wallet's units, every side with its own mint, its
 * own multiplier and its own unit check. USD values do not change: the amount grows by the multiplier and the price
 * falls by it. A side whose multiplier is 1, or whose amounts the transaction shows are already in the wallet's units,
 * is left as it is. Where the transaction cannot tell, the amounts are taken as raw and the swap says so. A token whose
 * mint could not be read is left as Coingecko reports it and the swap says so.
 */
export function withScaledUi(
  swaps: readonly Swap[],
  changesByTransaction: ReadonlyMap<string, readonly TokenChange[]>,
  wallet: string,
  mints: ScaledMints,
): Swap[] {
  const swapsOf = new Map<string, Swap[]>();
  for (const swap of swaps) swapsOf.set(swap.txSignature, [...(swapsOf.get(swap.txSignature) ?? []), swap]);
  return swaps.map((swap) => {
    const siblings = swapsOf.get(swap.txSignature) ?? [swap];
    const changes = changesByTransaction.get(swap.txSignature) ?? [];
    const sides: SideKey[] = ["sold", "bought"];
    const entries = sides.map((side) => ({
      side,
      entry: entryFor(swap, swap[side].address, mints, siblings, changes, wallet),
    }));
    const found = entries.flatMap(({ side, entry }) => (entry === null ? [] : [{ side, entry }]));
    if (found.length === 0) return swap;
    const converted = found.reduce((current, { side, entry }) => convertSide(current, side, entry), swap);
    return { ...converted, scaledUi: found.map(({ entry }) => entry) };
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
