import type { RecordedToken } from "@/lib/coingecko/recording/manifest";
import { formatInteger } from "@/lib/shared/format";
import type { NewsProfile } from "@/lib/headline/schema/profile";
import { TokenChip } from "./token-chip";

type Candidate = NewsProfile["candidates"][number];

type TokenChipsProps = {
  /** The tokens with their headlines, most first. Null while none was read: the recorded tokens are then offered with no count. */
  candidates: NewsProfile["candidates"] | null;
  recorded: readonly RecordedToken[];
  /** The mint of the token on screen. */
  selected: string;
  onPick: (address: string) => void;
};

type ChipRowProps = Omit<TokenChipsProps, "candidates" | "recorded"> & {
  label: string;
  tokens: readonly (Omit<Candidate, "count"> & { count: number | null })[];
};

function ChipRow({ label, tokens, selected, onPick }: ChipRowProps) {
  if (tokens.length === 0) return null;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="w-28 shrink-0 text-caption text-app-muted">{label}</span>
      {tokens.map(({ address, symbol, count, stock, fromImportance }) => (
        <button
          key={address}
          type="button"
          aria-pressed={address === selected}
          onClick={() => onPick(address)}
          className={`accent-focus inline-flex h-8 items-center gap-1.5 rounded-lg border p-0.5 pr-1 transition-colors ${address === selected ? "border-app-hairline-strong bg-app-selected" : "border-transparent hover:bg-app-chip"}`}
        >
          <TokenChip symbol={symbol} mint={address} />
          {stock && <span className="text-caption text-app-faint">Stock</span>}
          {count !== null && (
            <span className="pr-1.5 text-caption tabular-nums text-app-muted">
              {formatInteger(count)}
              <span className="sr-only">
                {" "}
                {count === 1 ? "headline" : "headlines"}
                {fromImportance > 0 && ` at importance ${fromImportance} or more`}
              </span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/**
 * Tokens to pick, each with its number of headlines in the window, crypto and tokenized stocks on their own rows: a token
 * with none is not offered as a trade.
 */
export function TokenChips({ candidates, recorded, selected, onPick }: TokenChipsProps) {
  const offered =
    candidates ??
    recorded.map(({ address, symbol }) => ({ address, symbol, count: null, stock: false, fromImportance: 0 }));
  const crypto = offered.filter((token) => !token.stock);
  const stocks = offered.filter((token) => token.stock);
  if (offered.length === 0) return null;
  return (
    <div role="group" aria-label="Tokens with headlines" className="flex flex-col gap-1.5">
      <p className="text-caption text-app-muted">Pick a token. The number is its headlines in the backtest window.</p>
      <ChipRow label="Crypto" tokens={crypto} selected={selected} onPick={onPick} />
      <ChipRow
        label={
          stocks[0]?.fromImportance ? `Tokenized stocks, importance ${stocks[0].fromImportance}+` : "Tokenized stocks"
        }
        tokens={stocks}
        selected={selected}
        onPick={onPick}
      />
    </div>
  );
}
