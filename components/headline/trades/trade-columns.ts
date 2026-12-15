/**
 * The column titles of the trade table, one line per trade. The row's details hold the inputs of every figure. A
 * `wide` column is drawn from 1,024 px: under it the headline keeps its room and the details still show the value.
 */
export const TRADE_COLUMNS = [
  { title: "Status" },
  { title: "Read (UTC)" },
  { title: "Headline" },
  { title: "Importance", numeric: true, wide: true },
  { title: "Entry to exit (USD)", wide: true },
  { title: "Gross", numeric: true },
  { title: "Cost", numeric: true },
  { title: "Net (USD)", numeric: true },
] as const;

/** The classes of a `wide` column's cells. */
export const WIDE = "max-lg:hidden";
