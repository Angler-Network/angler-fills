import type { ReactNode } from "react";

type SourceNoteProps = {
  /** ISO time of the Coingecko read, when the note names one. */
  asOf?: string;
  children: ReactNode;
};

const ISO_MINUTE_LENGTH = 16;

export function SourceNote({ asOf, children }: SourceNoteProps) {
  return (
    <p className="text-label text-app-faint">
      Source: {children}
      {asOf === undefined ? "" : ` Read at ${asOf.slice(0, ISO_MINUTE_LENGTH).replace("T", " ")} UTC.`}
    </p>
  );
}
