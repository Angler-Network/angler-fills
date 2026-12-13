import type { ReactNode } from "react";
import { ScrollTable } from "./scroll-table";

/** The classes of a body row. */
export const DATA_ROW = "border-t border-app-hairline align-top";

type DataTableProps = {
  /** Names the scroll region for a screen reader. */
  scrollLabel: string;
  headings: readonly string[];
  /** For a table of few columns: it scrolls sideways below a narrower width. */
  compact?: boolean;
  children: ReactNode;
} & ({ labelledBy: string; label?: never } | { label: string; labelledBy?: never });

/** A wide table of rows with a heading row, in a box that scrolls sideways. The caller draws the body rows. */
export function DataTable({ scrollLabel, headings, compact = false, label, labelledBy, children }: DataTableProps) {
  return (
    <ScrollTable label={scrollLabel}>
      <table
        aria-label={label}
        aria-labelledby={labelledBy}
        className={`w-full text-left text-control ${compact ? "min-w-[44rem]" : "min-w-[72rem]"}`}
      >
        <thead>
          <tr className="text-caption text-app-muted">
            {headings.map((heading) => (
              <th key={heading} scope="col" className="px-3 py-2 font-normal">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </ScrollTable>
  );
}
