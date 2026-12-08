import type { ReactNode } from "react";

const TONES = {
  /** A state with nothing to act on: recorded, ok, disarmed. */
  neutral: "bg-app-chip text-app-muted",
  /** The interaction colour is for a live-data dot only: the text stays plain. */
  live: "bg-app-chip text-app-ink",
  /** A state the reader should look at: thin, blocked, stale. The red of the other warnings of the app. */
  warn: "bg-app-chip text-app-down",
} as const;

type BadgeProps = {
  tone: keyof typeof TONES;
  children: ReactNode;
  /** A longer explanation, shown on hover. */
  title?: string;
};

/** A short status word: live or demo, thin, taken, blocked, armed. One component for every screen. */
export function Badge({ tone, children, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-control px-1.5 py-0.5 text-label font-medium uppercase ${TONES[tone]}`}
    >
      {tone === "live" && <span aria-hidden className="size-1.5 rounded-full bg-app-brand" />}
      {children}
    </span>
  );
}
