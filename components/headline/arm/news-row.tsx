import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { type Severity, severityOf } from "@/lib/headline/severity";
import { Badge } from "../../ui/badge";

/** More coin tags than this on one headline are folded into "+n". */
const COIN_TAGS_SHOWN = 5;

/** The 3px edge of a row: red for breaking, amber for important, none below. */
const EDGE: Record<Severity, string> = {
  breaking: "bg-app-down-fill",
  important: "bg-app-warn",
  notable: "bg-transparent",
};

/** The importance box: its border and figure in the severity's colour. */
const SCORE: Record<Severity, string> = {
  breaking: "border-app-down/60 text-app-down",
  important: "border-app-warn/60 text-app-warn",
  notable: "border-app-hairline-strong text-app-ink",
};

type NewsRowProps = {
  title: string;
  /** Only an http(s) link. */
  url: string | null;
  /** The publisher's title, when `title` is a translation or a summary of it. */
  originalTitle?: string | undefined;
  /** The language code of `originalTitle`. */
  language?: string | undefined;
  /** The coins Angler tagged the headline with: the reader sees why a story about RAY matched JUP. */
  coins?: readonly string[] | undefined;
  /** Angler's importance, 0 to 100. */
  importance: number;
  /** The line above the title: when Angler read it, when it was published. */
  meta: ReactNode;
  /** A smaller title, for a list of headlines. */
  compact?: boolean;
  /** A line under the title: why it matched or not. */
  children?: ReactNode;
};

function CoinTags({ coins }: { coins: readonly string[] }) {
  const distinct = [...new Set(coins)];
  const shown = distinct.slice(0, COIN_TAGS_SHOWN);
  const folded = distinct.length - shown.length;
  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-1" aria-label="Coins in the headline">
      {shown.map((coin) => (
        <Badge key={coin} tone="neutral">
          {coin}
        </Badge>
      ))}
      {folded > 0 && <span className="text-label text-app-faint">+{folded}</span>}
    </span>
  );
}

/**
 * A headline as Angler Trade and Angler News draw it: a severity edge on the left, the source line in 11px with the
 * importance box on the right, the title in 13 or 14px semibold, then the coin tags. The title links the article.
 */
export function NewsRow({
  title,
  url,
  originalTitle,
  language,
  coins,
  importance,
  meta,
  compact = false,
  children,
}: NewsRowProps) {
  const severity = severityOf(importance);
  const titleClass = `font-semibold leading-snug text-app-ink ${compact ? "text-[13px]" : "text-[14px]"}`;
  return (
    <div className="group relative flex border-b border-app-hairline py-2.5 pr-1 pl-3 last:border-b-0">
      <span aria-hidden className={`absolute inset-y-2 left-0 w-[3px] rounded-r ${EDGE[severity]}`} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[11px] text-app-muted">
          <span className="min-w-0 truncate tabular-nums">{meta}</span>
          <span
            title={`Importance ${importance} of 100`}
            className={`ml-auto shrink-0 rounded-sm border px-1 py-[2px] text-[11px] leading-none font-semibold tabular-nums ${SCORE[severity]}`}
          >
            <span className="sr-only">Importance </span>
            {importance}
          </span>
        </div>
        <p className={`mt-1 ${titleClass}`}>
          {url === null ? (
            title
          ) : (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${title} (opens the article in a new tab)`}
              className="accent-focus rounded-sm decoration-app-faint underline-offset-2 hover:underline"
            >
              {title}
              <ExternalLink
                aria-hidden
                className="ml-1 inline size-3 align-baseline text-app-faint opacity-0 transition-opacity group-hover:opacity-100"
              />
            </a>
          )}
          {(originalTitle !== undefined || language !== undefined) && (
            <>
              {" "}
              <Badge
                tone="neutral"
                title={
                  originalTitle === undefined ? `Original language: ${language}` : `Original title: ${originalTitle}`
                }
              >
                {language ?? "translated"}
              </Badge>
            </>
          )}
        </p>
        {coins !== undefined && coins.length > 0 && <CoinTags coins={coins} />}
        {children}
      </div>
    </div>
  );
}
