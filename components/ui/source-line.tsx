"use client";

import { useNow } from "@/hooks/use-now";
import { formatAge } from "@/lib/format-age";
import type { Provenance } from "@/lib/provenance";
import { formatUtcClock, formatUtcSecond } from "@/lib/report/view/format-time";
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
  const readAtSeconds = Date.parse(provenance.readAt) / MS_PER_SECOND;
  const read =
    provenance.mode === "demo"
      ? `recorded ${formatUtcSecond(readAtSeconds)}`
      : `read ${formatUtcClock(readAtSeconds)} (${formatAge(now / MS_PER_SECOND - readAtSeconds)})`;
  const cache = provenance.cacheSeconds === null ? null : `cache up to ${provenance.cacheSeconds} s`;
  return (
    <p className="text-label text-app-faint tabular-nums">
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
