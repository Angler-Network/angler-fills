import Link from "next/link";

export type WayIn = {
  href: string;
  /** Verb and object: "Backtest a news rule". */
  title: string;
  /** The live number of the row, one line. Null: the read failed or there is nothing to count, and the line is left out. */
  figure: string | null;
  /** What the row does, one line. */
  caption: string;
  /** Where the figure comes from and when it was read, one short line. */
  source: string | null;
};

function Arrow() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WayRow({ way }: { way: WayIn }) {
  return (
    <li className="flex flex-1 border-t border-app-hairline first:border-t-0">
      <Link
        href={way.href}
        className="accent-focus group flex flex-1 items-center gap-4 px-4 py-3 transition-colors hover:bg-app-chip/40"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[13px] font-medium text-app-ink">{way.title}</span>
          {way.figure !== null && <span className="text-[12px] tabular-nums text-app-ink">{way.figure}</span>}
          <span className="text-[12px] text-app-muted">{way.caption}</span>
          {way.figure !== null && way.source !== null && (
            <span className="text-[12px] text-app-faint">{way.source}</span>
          )}
        </span>
        <span className="mt-px inline-flex shrink-0 items-center gap-1 text-[12px] text-app-muted group-hover:text-app-ink">
          View
          <Arrow />
        </span>
      </Link>
    </li>
  );
}

/** The ways in, as compact rows of one panel: each carries one number the server just read, where it has one. */
export function WaysPanel({ ways }: { ways: readonly WayIn[] }) {
  return (
    <section
      aria-label="Ways in"
      className="flex flex-col rounded-card border border-app-hairline bg-app-card shadow-card"
    >
      <header className="px-4 pt-3 pb-2">
        <h2 className="text-[13px] font-medium text-app-ink">Ways in</h2>
      </header>
      {/* The rows share the panel's height, which the featured card beside it sets, so no empty strip is left below them. */}
      <ul className="flex flex-1 flex-col border-t border-app-hairline">
        {ways.map((way) => (
          <WayRow key={way.href} way={way} />
        ))}
      </ul>
    </section>
  );
}
