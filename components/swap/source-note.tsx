import type { ReactNode } from "react";

type SourceNoteProps = {
  /** ISO time of the Coingecko read, when the note names one. */
  asOf?: string;
  /** The time is the one of a recording, not of a read: it is named "as of" and marked, so it is never taken for now. */
  recorded?: boolean;
  children: ReactNode;
};

const ISO_MINUTE_LENGTH = 16;

export function SourceNote({ asOf, recorded = false, children }: SourceNoteProps) {
  const time = asOf?.slice(0, ISO_MINUTE_LENGTH).replace("T", " ");
  return (
    <p className="text-label text-app-faint">
      Source: {children}
      {time === undefined ? "" : recorded ? ` As of ${time} UTC (recorded).` : ` Read at ${time} UTC.`}
    </p>
  );
}
