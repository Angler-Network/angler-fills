"use client";

import { useNow } from "@/hooks/use-now";
import { cacheText, readTimeText } from "@/lib/format-read-time";
import type { Provenance } from "@/lib/provenance";
import { MS_PER_SECOND } from "@/lib/time";

const AGE_TICK_MS = 5 * MS_PER_SECOND;

type SourceLineProps = {
  /** What the figures are: "Price", "Pools, liquidity and volume". */
  subject: string;
  provider: { name: string; url?: string };
  provenance: Provenance;
  /** A further clause that belongs to the figures, such as the time of the last candle. */
  detail?: string;
};

/**
 * The line under a group of figures: who gave them, from which endpoint, and when they were read, with the age that
 * keeps counting. In demo mode it says when the recording was made instead, because nothing is read from now.
 * It also carries the provider's attribution link.
 */
export function SourceLine({ subject, provider, provenance, detail }: SourceLineProps) {
  const now = useNow(AGE_TICK_MS);
  const read = readTimeText(provenance, now);
  const cache = cacheText(provenance.cacheSeconds);
  return (
    <p className="text-caption text-app-faint tabular-nums">
      {subject}:{" "}
      {provider.url === undefined ? (
        provider.name
      ) : (
        <a
          href={provider.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-app-muted underline underline-offset-2"
        >
          {provider.name}
        </a>
      )}{" "}
      <span title={provenance.endpoint}>{provenance.source}</span>
      {[read, cache, detail]
        .filter((part) => part !== null && part !== undefined)
        .map((part) => (
          <span key={part}> · {part}</span>
        ))}
    </p>
  );
}
