import type { ReactNode } from "react";
import { formatUtcIso } from "@/lib/report/view/format-time";

type SourceNoteProps = {
  /** ISO time of the Coingecko read, when the note names one. */
  asOf?: string;
  /** The time is the one of a recording, not of a read: it is named "as of" and marked, so it is never taken for now. */
  recorded?: boolean;
  children: ReactNode;
};

export function SourceNote({ asOf, recorded = false, children }: SourceNoteProps) {
  const time = asOf === undefined ? undefined : formatUtcIso(asOf);
  return (
    <p className="text-label text-app-faint">
      Source: {children}
      {time === undefined ? "" : recorded ? ` As of ${time} (recorded).` : ` Read at ${time}.`}
    </p>
  );
}
