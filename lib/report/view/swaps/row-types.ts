import type { ReportRow } from "../../schema/report-schema";

export type PricedRow = Extract<ReportRow, { status: "priced" }>;
export type UnpricedRow = Extract<ReportRow, { status: "no_market_price" }>;
export type UnreliableRow = Extract<ReportRow, { status: "unreliable_market_price" }>;
/** The rows that have a cost: the priced ones, and the unreliable ones that show it as not in the totals. */
export type CostRow = PricedRow | UnreliableRow;
export type InvalidAmountRow = Extract<ReportRow, { status: "invalid_amount" }>;
export type UnreadMultiplierRow = Extract<ReportRow, { status: "multiplier_not_read" }>;
export type BudgetExhaustedRow = Extract<ReportRow, { status: "budget_exhausted" }>;
export type RowSwap = ReportRow["swap"];
