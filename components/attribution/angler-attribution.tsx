import { ANGLER_ATTRIBUTION_URL } from "@/lib/links";

type AnglerAttributionProps = {
  /** What the data is, for example "News". */
  subject: string;
};

export function AnglerAttribution({ subject }: AnglerAttributionProps) {
  return (
    <p className="text-label text-app-faint">
      {subject} by{" "}
      <a
        href={ANGLER_ATTRIBUTION_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-app-muted underline underline-offset-2"
      >
        Angler
      </a>
    </p>
  );
}
