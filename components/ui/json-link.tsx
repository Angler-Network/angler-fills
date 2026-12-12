type JsonLinkProps = {
  /** The route that answers with the figures of the result on screen. */
  href: string;
  /** What the JSON is of, for a screen reader: "backtest", "report". */
  subject: string;
};

/** Opens the figures of a result as the JSON the API answers, so a person or an agent can read the same numbers. */
export function JsonLink({ href, subject }: JsonLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      aria-label={`Open the ${subject} as JSON, in a new tab`}
      title="The same figures as JSON"
      className="accent-focus inline-flex items-center whitespace-nowrap rounded-control bg-app-chip px-2 py-0.5 font-mono text-caption text-app-muted underline underline-offset-2 hover:text-app-ink"
    >
      JSON
    </a>
  );
}
