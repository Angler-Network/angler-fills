import type { RecordedToken } from "@/lib/coingecko/recording/manifest";

type RecordedTokensProps = {
  tokens: readonly RecordedToken[];
  onPick: (address: string) => void;
};

/** The tokens the demo has data for, as buttons: the demo cannot search any other token. */
export function RecordedTokens({ tokens, onPick }: RecordedTokensProps) {
  if (tokens.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Recorded tokens">
      <span className="text-caption text-app-muted">Recorded:</span>
      {tokens.map((token) => (
        <button
          key={token.address}
          type="button"
          onClick={() => onPick(token.address)}
          className="rounded-control bg-app-chip px-2 py-1 text-caption text-app-ink hover:bg-app-hover"
          title={token.address}
        >
          {token.symbol}
        </button>
      ))}
    </div>
  );
}
