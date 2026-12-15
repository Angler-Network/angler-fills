import { Badge } from "../../ui/badge";

/** More coin tags than this on one headline are folded into "+n". */
const COIN_TAGS_SHOWN = 5;

type HeadlineTitleProps = {
  title: string;
  /** Only an http(s) link. */
  url: string | null;
  /** The publisher's title, when `title` is a translation or a summary of it. */
  originalTitle?: string | undefined;
  /** The language code of `originalTitle`. */
  language?: string | undefined;
  /** The coins Angler tagged the headline with: the reader sees why a story about RAY matched JUP. */
  coins?: readonly string[] | undefined;
  /** Classes of the title text. */
  className?: string;
};

function CoinTags({ coins }: { coins: readonly string[] }) {
  const distinct = [...new Set(coins)];
  const shown = distinct.slice(0, COIN_TAGS_SHOWN);
  const folded = distinct.length - shown.length;
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-1" aria-label="Coins in the headline">
      {shown.map((coin) => (
        <Badge key={coin} tone="neutral">
          {coin}
        </Badge>
      ))}
      {folded > 0 && <span className="text-caption text-app-faint">+{folded}</span>}
    </span>
  );
}

/** A headline in English, with the language of the original as a tag and the original on hover, and its coin tags. */
export function HeadlineTitle({
  title,
  url,
  originalTitle,
  language,
  coins,
  className = "text-app-ink",
}: HeadlineTitleProps) {
  return (
    <>
      {url === null ? (
        <span className={className}>{title}</span>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${title} (opens the article in a new tab)`}
          className={`${className} underline underline-offset-2`}
        >
          {title}
        </a>
      )}
      {(originalTitle !== undefined || language !== undefined) && (
        <>
          {" "}
          <Badge
            tone="neutral"
            title={originalTitle === undefined ? `Original language: ${language}` : `Original title: ${originalTitle}`}
          >
            {language ?? "translated"}
          </Badge>
        </>
      )}
      {coins !== undefined && coins.length > 0 && <CoinTags coins={coins} />}
    </>
  );
}
