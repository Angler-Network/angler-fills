import { shortAddress } from "@/lib/solana/tokens";

type TokenChipProps = {
  symbol: string;
  mint: string;
};

/** A token as its symbol with a monogram, and its mint in the tooltip: nobody has to read a mint to know the token. */
export function TokenChip({ symbol, mint }: TokenChipProps) {
  return (
    <span
      title={`${symbol} · ${shortAddress(mint)} · ${mint}`}
      className="inline-flex h-7 items-center gap-1.5 rounded-control bg-app-chip px-2 text-control font-semibold text-app-ink"
    >
      <span aria-hidden className="grid size-4 place-items-center rounded-full bg-app-hairline-strong text-[10px]">
        {symbol.slice(0, 1).toUpperCase()}
      </span>
      {symbol}
    </span>
  );
}
