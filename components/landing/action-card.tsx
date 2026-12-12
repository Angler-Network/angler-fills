import Link from "next/link";

type ActionCardProps = {
  href: string;
  /** Verb and object: "Backtest a news rule". */
  title: string;
  /** The live number of the card, one line. Null: the read failed or there is nothing to count, and the line is left out. */
  figure: string | null;
  /** What the card does, one line. */
  caption: string;
};

/** One of the three ways in: a link whose card carries one number that the server just read. */
export function ActionCard({ href, title, figure, caption }: ActionCardProps) {
  return (
    <Link
      href={href}
      className="accent-focus flex flex-col gap-1 rounded-card bg-app-card p-4 hover:bg-app-hover focus-visible:bg-app-hover"
    >
      <span className="text-title text-app-ink">{title}</span>
      {figure !== null && <span className="text-body tabular-nums text-app-ink">{figure}</span>}
      <span className="text-caption text-app-muted">{caption}</span>
    </Link>
  );
}
