import { MS_PER_SECOND } from "@/lib/time";
import { multiplierAt, type ScaledUi } from "@/lib/solana/scaled-ui";

type ScaledTokenNoteProps = {
  symbol: string;
  scaledUi: ScaledUi;
};

/**
 * Coingecko prices a Token-2022 scaled token per raw token in some pools and per wallet token in others, and says
 * which in neither, so the pool prices on this screen can differ by the multiplier. The swap card converts its amounts.
 */
export function ScaledTokenNote({ symbol, scaledUi }: ScaledTokenNoteProps) {
  const multiplier = multiplierAt(scaledUi, Date.parse(scaledUi.readAt) / MS_PER_SECOND);
  return (
    <p className="rounded-inset border border-app-hairline p-2.5 text-label text-app-muted">
      {symbol} is a scaled token: your wallet shows its on-chain amount times {multiplier}. Coingecko prices some of its
      pools per on-chain token and others per wallet token, so pool prices below can differ by that factor. The swap
      card shows wallet amounts. Multiplier from the mint&apos;s scaledUiAmountConfig extension, read{" "}
      {scaledUi.readAt.slice(0, 19)} UTC.
    </p>
  );
}
