/**
 * The Angler terminal's segmented controls and filter chips: a chip-tone track with ink-filled options, and chips
 * that fill with ink when on. One place, so every toggle of the app looks the same.
 */

/** The track of a segmented control: options sit inside it. */
export const SEGMENT_TRACK = "inline-flex h-9 items-center gap-0.5 rounded-xl bg-app-chip p-1";

/** One option of a segmented control. */
export function segmentClass(active: boolean): string {
  return `accent-focus inline-flex h-7 items-center rounded-lg px-3 text-[12px] font-semibold transition-colors ${
    active ? "bg-app-ink text-app-card" : "text-app-muted hover:text-app-ink"
  }`;
}

/** A filter chip: a toggle that stands alone (a sort order, a segment of the funnel, a token). */
export function chipClass(active: boolean): string {
  return `accent-focus inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
    active ? "bg-app-ink text-app-card" : "bg-app-chip text-app-muted hover:text-app-ink"
  }`;
}
