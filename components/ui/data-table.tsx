import type { ReactNode } from "react";
import { ScrollTable } from "./scroll-table";

/** The classes of a body row. */
export const DATA_ROW = "border-t border-app-hairline align-top";

type DataTableProps = {
  /** Names the scroll region for a screen reader. */
  scrollLabel: string;
  headings: readonly string[];
  /** The headings of number columns: right-aligned, as their cells are, so a figure sits under its heading. */
  numeric?: ReadonlySet<string>;
  /** For a table of few columns: it scrolls sideways below a narrower width. */
  compact?: boolean;
  /** Below `md` each row is a card the caller lays out (no heading row, no sideways scroll). */
  cardsOnPhone?: boolean;
  children: ReactNode;
} & ({ labelledBy: string; label?: never } | { label: string; labelledBy?: never });

/** A wide table of rows with a heading row, in a box that scrolls sideways. The caller draws the body rows. */
export function DataTable({
  scrollLabel,
  headings,
  numeric,
  compact = false,
  cardsOnPhone = false,
  label,
  labelledBy,
  children,
}: DataTableProps) {
  return (
    <ScrollTable label={scrollLabel}>
      <table
        aria-label={label}
        aria-labelledby={labelledBy}
        className={`w-full text-left text-body ${compact ? "min-w-[44rem]" : "min-w-[72rem]"} ${cardsOnPhone ? "max-md:block max-md:min-w-0" : ""}`}
      >
        <thead className={cardsOnPhone ? "max-md:hidden" : undefined}>
          <tr className="text-caption text-app-muted">
            {headings.map((heading) => (
              <th
                key={heading}
                scope="col"
                className={`px-3 py-2 font-normal ${numeric?.has(heading) === true ? "text-right" : ""}`}
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={cardsOnPhone ? "max-md:block" : undefined}>{children}</tbody>
      </table>
    </ScrollTable>
  );
}
