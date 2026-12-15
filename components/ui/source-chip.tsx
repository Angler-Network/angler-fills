"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNow } from "@/hooks/use-now";
import { useReceivedAt } from "@/hooks/use-received-at";
import { cacheText, chipTimeText, readTimeText, readStampText } from "@/lib/shared/format-read-time";
import type { Provenance } from "@/lib/shared/provenance";
import { readAgeSeconds } from "@/lib/shared/async/stale-read";
import { MS_PER_SECOND } from "@/lib/shared/time";

const AGE_TICK_MS = 5 * MS_PER_SECOND;
/** The gap the open text keeps to the edge of the screen, and the width it has when there is room. */
const VIEWPORT_MARGIN_PX = 16;
const PANEL_WIDTH_PX = 288;
/** The gap between the chip and its open text. */
const PANEL_GAP_PX = 4;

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
  const [placement, setPlacement] = useState({ topPx: 0, leftPx: 0, widthPx: PANEL_WIDTH_PX, chipTopPx: 0 });
  const root = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const receivedAt = useReceivedAt(provenance, now);
  const age = readAgeSeconds({ provenance, receivedAt }, now);
  const time = chipTimeText(provenance, age);
  const label = provider.chipLabel ?? provider.name;
  const cache = cacheText(provenance.cacheSeconds);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      const inside = (node: Node) => root.current?.contains(node) === true || panel.current?.contains(node) === true;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !inside(event.target as Node)) {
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

  // The text opens on the page's body, under the chip, so no card, table or scroll box around the chip clips it. A chip
  // late in a row opens it shifted back by the overflow, and no wider than the screen. The width is the page's, not the
  // window's: on a phone the window grows to fit an overflowing page.
  function toggle() {
    const rect = root.current?.getBoundingClientRect();
    if (!open && rect !== undefined) {
      const screenPx = document.documentElement.clientWidth;
      const widthPx = Math.min(PANEL_WIDTH_PX, screenPx - 2 * VIEWPORT_MARGIN_PX);
      const shiftPx = Math.max(0, rect.left + widthPx - (screenPx - VIEWPORT_MARGIN_PX));
      setPlacement({
        topPx: rect.bottom + window.scrollY + PANEL_GAP_PX,
        leftPx: Math.max(VIEWPORT_MARGIN_PX, rect.left - shiftPx) + window.scrollX,
        widthPx,
        chipTopPx: rect.top + window.scrollY,
      });
    }
    setOpen(!open);
  }

  // A chip near the foot of the window opens its text above itself when there is no room below. The room ends at the
  // bars at the foot of the screen, whose height the page keeps as its bottom scroll padding.
  useLayoutEffect(() => {
    const height = panel.current?.offsetHeight;
    if (!open || height === undefined) return;
    const bars = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0;
    const bottom = placement.topPx - window.scrollY + height;
    const above = placement.chipTopPx - PANEL_GAP_PX - height;
    if (bottom > window.innerHeight - bars && above >= window.scrollY) {
      setPlacement((current) => ({ ...current, topPx: above }));
    }
  }, [open, placement.topPx, placement.chipTopPx]);

  return (
    <span
      ref={root}
      role="group"
      aria-label={`Source: ${subject}`}
      className="relative inline-flex"
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (!root.current?.contains(next) && !panel.current?.contains(next)) setOpen(false);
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
      {open &&
        createPortal(
          <div
            ref={panel}
            id={panelId}
            tabIndex={-1}
            style={{ width: placement.widthPx, top: placement.topPx, left: placement.leftPx }}
            className="absolute z-40 flex flex-col gap-1 rounded-inset border border-app-hairline-strong bg-app-dialog p-3 text-caption text-app-muted shadow-card"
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
          </div>,
          document.body,
        )}
    </span>
  );
}
