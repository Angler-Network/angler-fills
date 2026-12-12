/**
 * The column titles of the trade table. The net result sits next to the status, so a row reads "Taken, +$3.20" at once.
 * On a small screen a trade is a card, and each value carries its title.
 */
export const TRADE_COLUMNS = {
  status: "Status",
  net: "Net (USD)",
  news: "News",
  entry: "Entry candle (close, USD)",
  exit: "Exit candle (close, USD)",
  gross: "Gross (USD, % of size)",
  estimate: "Entry cost (gate, bps)",
  cost: "Round-trip cost (est., USD, bps)",
} as const;

/** The classes of a cell: a table cell from `md` up, a block below it (its title is then a visible label inside it). */
export const CELL = "px-3 py-2 max-md:block max-md:px-0 max-md:py-1";

/** The classes of the title inside a cell: shown on a phone, where the column headings are hidden; the heading names the cell above it. */
export const CELL_TITLE = "block text-caption text-app-muted md:hidden";
