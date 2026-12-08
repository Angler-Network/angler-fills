import { COINGECKO_ATTRIBUTION_URL } from "@/lib/links";

type CoingeckoAttributionProps = {
  /** What the data is, for example "Prices" or "Pool candles". */
  subject: string;
};

export function CoingeckoAttribution({ subject }: CoingeckoAttributionProps) {
  return (
    <p className="text-label text-app-faint">
      {subject} by{" "}
      <a
        href={COINGECKO_ATTRIBUTION_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-app-muted underline-offset-2 hover:underline"
      >
        CoinGecko
      </a>
    </p>
  );
}
