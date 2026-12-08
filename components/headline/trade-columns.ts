import { COST_NAME } from "@/lib/headline/view/trade-row";

/** The column titles of the trade table. On a small screen a trade is a card, and each value carries its title. */
export const TRADE_COLUMNS = {
  status: "Status",
  news: "News",
  entry: "Entry candle (open, USD)",
  exit: "Exit candle (open, USD)",
  gross: "Gross (USD, % of size)",
  estimate: "Estimated cost, the gate (bps)",
  cost: `${COST_NAME} (USD, bps)`,
  net: "Net (USD)",
} as const;

/** The classes of a cell: a table cell from `md` up, a block below it (its title is then a visible label inside it). */
export const CELL = "px-3 py-2 max-md:block max-md:px-0 max-md:py-1";

/** The classes of the title inside a cell: shown on a phone, where the column headings are hidden; the heading names the cell above it. */
export const CELL_TITLE = "block text-label text-app-muted md:hidden";
