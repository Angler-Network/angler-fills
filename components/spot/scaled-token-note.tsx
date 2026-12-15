import { MS_PER_SECOND } from "@/lib/shared/time";
import { multiplierAt, type ScaledUi } from "@/lib/solana/scaled-ui/scaled-ui";

type ScaledTokenNoteProps = {
  symbol: string;
  scaledUi: ScaledUi;
};

/**
 * Coingecko prices a Token-2022 scaled token per raw token in some pools and per wallet token in others, and says
 * which in neither. The pools route decides the unit of each pool against a Jupiter quote and converts the raw ones;
 * a pool whose unit it cannot decide keeps Coingecko's price and says so. The swap card converts its amounts.
 */
export function ScaledTokenNote({ symbol, scaledUi }: ScaledTokenNoteProps) {
  const multiplier = multiplierAt(scaledUi, Date.parse(scaledUi.readAt) / MS_PER_SECOND);
  return (
    <p className="rounded-inset border border-app-hairline p-2.5 text-caption text-app-muted">
      {symbol} is a scaled token: your wallet shows its on-chain amount times {multiplier}. Coingecko prices some of its
      pools per on-chain token and others per wallet token. The prices below are in wallet units where the unit of the
      pool could be decided; a pool marked &quot;price as listed&quot; shows Coingecko&apos;s price as it is, in a unit
      the app could not tell. Liquidity and volume are USD and do not change. Multiplier from the mint&apos;s
      scaledUiAmountConfig extension, read {scaledUi.readAt.slice(0, 19)} UTC.
    </p>
  );
}
