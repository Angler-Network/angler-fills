import { NOT_AVAILABLE } from "@/lib/shared/format";
import type { LatestHeadline } from "@/lib/landing/market-row";
import { RelativeAge } from "./relative-age";

type HeadlineCellProps = {
  headline: LatestHeadline | null;
};

/** The latest headline of a token as a news row: the site and how long ago Angler read it, the title, and its importance. */
export function HeadlineCell({ headline }: HeadlineCellProps) {
  if (headline === null) return <span className="text-app-faint">{NOT_AVAILABLE}</span>;
  const title = <span className="truncate font-medium text-app-ink">{headline.title}</span>;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="flex items-center gap-1.5 text-[11px] text-app-muted">
          {headline.site !== null && <span className="truncate text-app-ink/80">{headline.site}</span>}
          <RelativeAge at={headline.ingestedAt} />
        </span>
        {headline.url === null ? (
          title
        ) : (
          <a
            href={headline.url}
            target="_blank"
            rel="noopener noreferrer"
            title={headline.title}
            className="accent-focus flex min-w-0 decoration-app-faint underline-offset-2 hover:underline"
          >
            {title}
          </a>
        )}
      </div>
      <span
        title={`Angler importance ${headline.importanceScore} of 100`}
        className="shrink-0 rounded-sm border border-app-hairline-strong px-1 py-[2px] text-[11px] font-semibold leading-none tabular-nums text-app-ink"
      >
        {headline.importanceScore}
      </span>
    </div>
  );
}
