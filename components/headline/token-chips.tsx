import type { RecordedToken } from "@/lib/coingecko/manifest";
import type { NewsProfile } from "@/lib/headline/profile";
import { TokenChip } from "./token-chip";

type TokenChipsProps = {
  /** The tokens with their headlines, most first. Null while none was read: the recorded tokens are then offered with no count. */
  candidates: NewsProfile["candidates"] | null;
  recorded: readonly RecordedToken[];
  /** The mint of the token on screen. */
  selected: string;
  onPick: (address: string) => void;
};

/** Tokens to pick, each with its number of headlines in the window: a token with none is not offered as a trade. */
export function TokenChips({ candidates, recorded, selected, onPick }: TokenChipsProps) {
  const offered = candidates ?? recorded.map(({ address, symbol }) => ({ address, symbol, count: null }));
  if (offered.length === 0) return null;
  return (
    <div role="group" aria-label="Tokens with headlines" className="flex flex-wrap items-center gap-2">
      <span className="text-caption text-app-muted">Tokens with headlines:</span>
      {offered.map(({ address, symbol, count }) => (
        <button
          key={address}
          type="button"
          aria-pressed={address === selected}
          onClick={() => onPick(address)}
          className={`inline-flex items-center gap-1.5 rounded-control p-0.5 hover:bg-app-hover ${address === selected ? "outline-2 outline-app-hairline-strong" : ""}`}
        >
          <TokenChip symbol={symbol} mint={address} />{" "}
          {count !== null && (
            <span className="pr-1.5 text-caption tabular-nums text-app-muted">
              {count}
              <span className="sr-only"> {count === 1 ? "headline" : "headlines"}</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
