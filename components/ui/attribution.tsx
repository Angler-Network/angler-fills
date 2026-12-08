import { PROVIDERS } from "@/lib/links";

type AttributionProps = {
  /** What the data is, for example "Prices" or "News". */
  subject: string;
  provider: { name: string; url: string };
};

function Attribution({ subject, provider }: AttributionProps) {
  return (
    <p className="text-label text-app-faint">
      {subject} by{" "}
      <a
        href={provider.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-app-muted underline underline-offset-2"
      >
        {provider.name}
      </a>
    </p>
  );
}

export function CoingeckoAttribution({ subject }: Pick<AttributionProps, "subject">) {
  return <Attribution subject={subject} provider={PROVIDERS.coingecko} />;
}

export function AnglerAttribution({ subject }: Pick<AttributionProps, "subject">) {
  return <Attribution subject={subject} provider={PROVIDERS.angler} />;
}
