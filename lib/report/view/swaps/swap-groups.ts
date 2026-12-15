import { parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";
import type { ReportRow } from "../../schema/report-schema";
import type { PricedRow } from "./row-types";
import { compareText, STATUS_ORDER } from "./sort-rows";

/** The swaps of one transaction: a route through several pools is one transaction with a leg for each pool. */
export type SwapGroup = {
  signature: string;
  /** In the order the report lists them. */
  legs: ReportRow[];
  /** The legs that are in the totals. */
  priced: PricedRow[];
  /** `priced` when at least one leg is in the totals: the page lists those first. */
  status: "priced" | "unpriced";
};

export type SwapOrder = "cost" | "time";

export function groupLegs(rows: readonly ReportRow[]): SwapGroup[] {
  const groups = new Map<string, SwapGroup>();
  for (const row of rows) {
    const group = groups.get(row.swap.txSignature) ?? {
      signature: row.swap.txSignature,
      legs: [],
      priced: [],
      status: "unpriced",
    };
    group.legs.push(row);
    if (row.status === "priced") {
      group.priced.push(row);
      group.status = "priced";
    }
    groups.set(group.signature, group);
  }
  return [...groups.values()];
}

/** The venues of a transaction, in the order of its legs, each once: "meteora, pumpswap" for a route through both. */
export function venuesOf(group: Pick<SwapGroup, "legs">): string {
  return [...new Set(group.legs.map((leg) => leg.swap.dex))].join(", ");
}

/** What the transaction cost over the legs that are in the totals. Null when none is. */
export function groupFigures(group: SwapGroup): { valueIn: string; totalCost: string; costBps: string } | null {
  const [first, ...rest] = group.priced;
  if (first === undefined) return null;
  if (rest.length === 0) return { valueIn: first.valueIn, totalCost: first.totalCost, costBps: first.costBps };
  const valueIn = group.priced.reduce((sum, row) => sum.plus(row.valueIn), parseDecimal("0"));
  const totalCost = group.priced.reduce((sum, row) => sum.plus(row.totalCost), parseDecimal("0"));
  return {
    valueIn: toDecimalString(valueIn),
    totalCost: toDecimalString(totalCost),
    costBps: valueIn.gt(0) ? toDecimalString(ratioToBps(totalCost, valueIn)) : "0",
  };
}

function firstLeg(group: SwapGroup): ReportRow {
  const [first] = group.legs;
  if (first === undefined) throw new Error("A swap group has no leg");
  return first;
}

function timeOf(group: SwapGroup): number {
  return Math.min(...group.legs.map((row) => row.swap.timestamp));
}

function compareGroups(order: SwapOrder) {
  return (a: SwapGroup, b: SwapGroup): number => {
    const byClass = Number(a.status === "unpriced") - Number(b.status === "unpriced");
    if (byClass !== 0) return byClass;
    if (a.status === "unpriced") {
      const byStatus = STATUS_ORDER[firstLeg(a).status] - STATUS_ORDER[firstLeg(b).status];
      if (byStatus !== 0) return byStatus;
    } else if (order === "cost") {
      const byCost = parseDecimal(groupFigures(b)?.totalCost ?? "0").cmp(groupFigures(a)?.totalCost ?? "0");
      if (byCost !== 0) return byCost;
    }
    const byTime = order === "time" ? timeOf(b) - timeOf(a) : timeOf(a) - timeOf(b);
    return byTime || compareText(a.signature, b.signature);
  };
}

/** Transactions with a priced leg first, by cost (dearest first) or by time (newest first); then the rest, so none is hidden. */
export function sortGroups(groups: readonly SwapGroup[], order: SwapOrder): SwapGroup[] {
  return [...groups].sort(compareGroups(order));
}
