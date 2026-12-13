"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useNow } from "@/hooks/use-now";
import { useReceivedAt } from "@/hooks/use-received-at";
import { cacheText, chipTimeText, readTimeText, readStampText } from "@/lib/format-read-time";
import type { Provenance } from "@/lib/provenance";
import { readAgeSeconds } from "@/lib/stale-read";
import { MS_PER_SECOND } from "@/lib/time";

const AGE_TICK_MS = 5 * MS_PER_SECOND;
/** The gap the open text keeps to the edge of the screen, and the width it has when there is room. */
const VIEWPORT_MARGIN_PX = 16;
const PANEL_WIDTH_PX = 288;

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
  const [placement, setPlacement] = useState({ shiftPx: 0, widthPx: PANEL_WIDTH_PX });
  const root = useRef<HTMLSpanElement>(null);
  const panelId = useId();
  const receivedAt = useReceivedAt(provenance, now);
  const age = readAgeSeconds({ provenance, receivedAt }, now);
  const time = chipTimeText(provenance, age);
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

  // A chip late in a row would open its text past the screen's edge: it opens shifted back by the overflow, and no wider
  // than the screen. The width is the page's, not the window's: on a phone the window grows to fit an overflowing page.
  function toggle() {
    if (!open) {
      const screenPx = document.documentElement.clientWidth;
      const widthPx = Math.min(PANEL_WIDTH_PX, screenPx - 2 * VIEWPORT_MARGIN_PX);
      const left = root.current?.getBoundingClientRect().left ?? 0;
      setPlacement({ shiftPx: Math.max(0, left + widthPx - (screenPx - VIEWPORT_MARGIN_PX)), widthPx });
    }
    setOpen(!open);
  }

  return (
    <span
      ref={root}
      role="group"
      aria-label={`Source: ${subject}`}
      className="relative inline-flex"
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-chip bg-app-chip px-2 py-0.5 text-caption text-app-muted tabular-nums">
        {provider.url === undefined ? (
          label
        ) : (
          <a
            href={provider.url}
            target="_blank"
            rel="noopener noreferrer"
            className="accent-focus rounded-chip hover:text-app-ink hover:underline underline-offset-2"
          >
            {label}
          </a>
        )}
        <span aria-hidden>·</span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`Source of ${subject}, ${provenance.mode === "demo" ? time : `read ${time}`}`}
          title={readStampText(provenance)}
          onClick={toggle}
          className="accent-focus rounded-chip text-app-muted hover:text-app-ink hover:underline decoration-dotted underline-offset-2"
        >
          {time}
        </button>
      </span>
      {open && (
        <div
          id={panelId}
          tabIndex={-1}
          style={{ width: placement.widthPx, transform: `translateX(-${placement.shiftPx}px)` }}
          className="absolute left-0 top-full z-20 mt-1 flex flex-col gap-1 rounded-inset border border-app-hairline-strong bg-app-dialog p-3 text-caption text-app-muted"
        >
          <p className="font-medium text-app-ink">{subject}</p>
          <p>
            {provider.name} · <span title={provenance.endpoint}>{provenance.source}</span>
          </p>
          <p className="break-all font-mono text-app-faint">{provenance.endpoint}</p>
          {[readTimeText(provenance, now, age), cache, detail]
            .filter((part) => part !== null && part !== undefined)
            .map((part) => (
              <p key={part}>{part}</p>
            ))}
        </div>
      )}
    </span>
  );
}
