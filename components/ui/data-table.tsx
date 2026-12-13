import type { ReactNode } from "react";
import { ScrollTable } from "./scroll-table";

/** The classes of a body row. */
/** The classes of a body row: Angler Trade's 48 px rows with a hairline between them and a chip-tone hover. */
export const DATA_ROW = "h-12 border-t border-app-hairline align-middle transition-colors hover:bg-app-chip/40";

/** Below `md`, with `cardsOnPhone`, a row is a card: a grid of a main column and a figure on the right. */
export const PHONE_CARD =
  "max-md:grid max-md:h-auto max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:px-1 max-md:py-3 max-md:whitespace-normal";
/** A figure's name before it on a phone, where the heading row is hidden: set the name in `data-label`. */
export const PHONE_LABEL =
  "max-md:p-0 max-md:before:mr-1 max-md:before:text-app-faint max-md:before:content-[attr(data-label)]";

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
        className={`w-full text-left text-[12px] tabular-nums ${compact ? "min-w-[44rem]" : "min-w-[72rem]"} ${cardsOnPhone ? "max-md:block max-md:min-w-0" : ""}`}
      >
        <thead className={cardsOnPhone ? "max-md:hidden" : undefined}>
          <tr className="text-[11px] font-medium text-app-faint">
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
