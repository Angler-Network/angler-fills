/** Rows of each section of the cost block (cost, pool, own past cost, gauge), so the placeholder takes about the room of the block. */
const SECTION_ROWS = [6, 3, 1, 4] as const;

/** What the cost block looks like before it is there: the card does not jump when the quote and the prices arrive. */
export function PreTradeSkeleton() {
  return (
    <div
      role="status"
      aria-label="Reading the cost of this trade"
      className="flex animate-pulse flex-col gap-4 rounded-inset border border-app-hairline p-2.5"
    >
      <p className="text-caption text-app-muted">
        Reading the cost of this trade: prices, pool liquidity and the news.
      </p>
      {SECTION_ROWS.map((rows, section) => (
        <div key={section} aria-hidden className="flex flex-col gap-2">
          <div className="h-3.5 w-1/3 rounded-control bg-app-chip" />
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="flex items-center justify-between gap-4">
              <div className="h-3 w-1/2 rounded-control bg-app-chip" />
              <div className="h-3 w-1/5 rounded-control bg-app-chip" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
