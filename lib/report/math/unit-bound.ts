import type Decimal from "decimal.js";
import { Money, parseDecimal } from "../../shared/money";
import type { Swap } from "../types";

type BoundInput = {
  swap: Pick<Swap, "sold" | "scaledUi">;
  valueIn: string;
  valueOut: string;
};

/**
 * How many USD the cost of a swap can be off by because the unit of a scaled token's amounts is an assumption
 * (`converted_assumed`): the amounts were taken as raw and multiplied by the multiplier. If Coingecko reported the
 * wallet's units, the side's worth is its shown worth divided by the multiplier, so the cost moves by
 * `worth x |1 - 1 / multiplier|`. A swap whose units the transaction settled has no bound: zero.
 */
export function assumedUnitBoundUsd(row: BoundInput): Decimal {
  let bound: Decimal = new Money(0);
  for (const entry of row.swap.scaledUi ?? []) {
    if (entry.unit !== "converted_assumed") continue;
    const worth = parseDecimal(entry.mint === row.swap.sold.address ? row.valueIn : row.valueOut);
    bound = bound.plus(worth.times(new Money(1).minus(new Money(1).div(parseDecimal(entry.multiplier))).abs()));
  }
  return bound;
}
