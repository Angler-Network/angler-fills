"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useNow } from "@/hooks/use-now";
import { cacheText, chipTimeText, readTimeText, readStampText } from "@/lib/format-read-time";
import type { Provenance } from "@/lib/provenance";
import { MS_PER_SECOND } from "@/lib/time";

const AGE_TICK_MS = 5 * MS_PER_SECOND;

type SourceChipProps = {
  /** What the figures are: "Price", "Pools, liquidity and volume". */
  subject: string;
  provider: { name: string; chipLabel?: string; url?: string };
  provenance: Provenance;
  /** A further clause that belongs to the figures, such as the time of the last candle. */
  detail?: string;
};

/**
 * Who gave the figures next to it and when: "CoinGecko · 3 min ago". The provider is the attribution link; the time
 * opens today's full text (source, endpoint, read time to the second, cache and the clause that belongs to the figures).
 * In demo mode it says when the recording was made instead, because nothing is read from now.
 */
export function SourceChip({ subject, provider, provenance, detail }: SourceChipProps) {
  const now = useNow(AGE_TICK_MS);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const panelId = useId();
  const label = provider.chipLabel ?? provider.name;
  const cache = cacheText(provenance.cacheSeconds);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [open]);

  return (
    <span ref={root} role="group" aria-label={`Source: ${subject}`} className="relative inline-flex">
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-control bg-app-chip px-2 py-0.5 text-caption text-app-muted tabular-nums">
        {provider.url === undefined ? (
          label
        ) : (
          <a href={provider.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {label}
          </a>
        )}
        <span aria-hidden>·</span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          title={readStampText(provenance)}
          onClick={() => setOpen(!open)}
          className="accent-focus rounded-control text-app-ink underline decoration-dotted underline-offset-2"
        >
          {chipTimeText(provenance, now)}
        </button>
      </span>
      {open && (
        <div
          id={panelId}
          className="absolute left-0 top-full z-20 mt-1 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-inset border border-app-hairline-strong bg-app-dialog p-3 text-caption text-app-muted"
        >
          <p className="font-medium text-app-ink">{subject}</p>
          <p>
            {provider.name} · <span title={provenance.endpoint}>{provenance.source}</span>
          </p>
          <p className="break-all font-mono text-app-faint">{provenance.endpoint}</p>
          {[readTimeText(provenance, now), cache, detail]
            .filter((part) => part !== null && part !== undefined)
            .map((part) => (
              <p key={part}>{part}</p>
            ))}
        </div>
      )}
    </span>
  );
}
