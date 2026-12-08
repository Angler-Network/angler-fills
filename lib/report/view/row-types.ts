import type { ReportRow } from "../ingest/report-schema";

export type PricedRow = Extract<ReportRow, { status: "priced" }>;
export type UnpricedRow = Extract<ReportRow, { status: "no_market_price" }>;
export type UnreliableRow = Extract<ReportRow, { status: "unreliable_market_price" }>;
export type InvalidAmountRow = Extract<ReportRow, { status: "invalid_amount" }>;
export type RowSwap = ReportRow["swap"];
