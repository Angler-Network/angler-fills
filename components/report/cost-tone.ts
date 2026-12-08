import { parseDecimal } from "@/lib/money";

/** Red for a cost, green for a gain (the swap beat the market price), plain for zero. */
export function costTextClass(totalCost: string): string {
  const cost = parseDecimal(totalCost);
  if (cost.gt(0)) return "text-app-down";
  if (cost.lt(0)) return "text-app-up";
  return "text-app-ink";
}
