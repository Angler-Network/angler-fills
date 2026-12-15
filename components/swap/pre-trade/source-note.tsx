"use client";

import type { ReactNode } from "react";
import { useNow } from "@/hooks/use-now";
import { cacheText, readTimeText } from "@/lib/shared/format-read-time";
import type { Provenance } from "@/lib/shared/provenance";
import { MS_PER_SECOND } from "@/lib/shared/time";

const AGE_TICK_MS = 5 * MS_PER_SECOND;

type SourceNoteProps = {
  /** When and how the figures were read. A recording is named so, and is never taken for now. */
  read?: Pick<Provenance, "readAt" | "mode"> & { cacheSeconds?: number | null };
  children: ReactNode;
};

/** The sources of a section of the swap card, in words, with the time it was read to the second and its age. */
export function SourceNote({ read, children }: SourceNoteProps) {
  const now = useNow(AGE_TICK_MS);
  const time = read === undefined ? null : readTimeText(read, now);
  const cache = read === undefined ? null : cacheText(read.cacheSeconds ?? null);
  return (
    <p className="text-caption text-app-faint tabular-nums">
      Source: {children}
      {time === null ? "" : ` ${time[0]?.toUpperCase()}${time.slice(1)}${cache === null ? "" : `, ${cache}`}.`}
    </p>
  );
}
