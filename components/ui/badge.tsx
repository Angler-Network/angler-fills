import type { ReactNode } from "react";

const TONES = {
  /** A passed check: the pool is not thin, the guard allows. Not green: green means a price going up. */
  good: "bg-app-accent/15 text-app-ink",
  /** A warning that does not block: stale, an unreliable price, a medium cost. */
  warn: "bg-app-warn/15 text-app-warn",
  /** A block: the guard blocks, a thin pool. */
  bad: "bg-app-danger/15 text-app-danger",
  /** A fact with nothing to act on: recorded, disarmed. */
  neutral: "bg-app-chip text-app-muted",
  /** The interaction colour is for a live-data dot only: the text stays plain. */
  live: "bg-app-chip text-app-ink",
} as const;

type Tone = keyof typeof TONES;

const ICON_PATHS: Partial<Record<Tone, string>> = {
  good: "M2 6.5 4.8 9 10 3",
  warn: "M6 2.5v4.2M6 9.2v.1",
  bad: "M3 3l6 6M9 3 3 9",
  neutral: "M6 3.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z",
};

type BadgeProps = {
  tone: Tone;
  children: ReactNode;
  /** A longer explanation, shown on hover. */
  title?: string;
  /** Lets a long text break onto lines; by default a badge is one short line. */
  wrap?: boolean;
};

function ToneMark({ tone }: { tone: Tone }) {
  if (tone === "live") return <span aria-hidden className="size-1.5 rounded-full bg-app-brand" />;
  const path = ICON_PATHS[tone];
  if (path === undefined) return null;
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className="size-3 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

/** A short status in sentence case, with a mark that does not depend on colour. One component for every screen. */
export function Badge({ tone, children, title, wrap = false }: BadgeProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 ${wrap ? "" : "whitespace-nowrap"} rounded-chip px-2 py-0.5 text-caption font-medium ${TONES[tone]}`}
    >
      <ToneMark tone={tone} />
      {children}
    </span>
  );
}
