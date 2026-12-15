import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { connection } from "next/server";
import { CompactPrice } from "@/components/ui/compact-price";
import { SourceChip } from "@/components/ui/source-chip";
import { formatSignedPercent } from "@/lib/shared/format";
import { readTape, type TapeItem } from "@/lib/layout/tape";
import { PROVIDERS } from "@/lib/shared/links";
import { parseDecimal } from "@/lib/shared/money";

/** Pixels the tape moves a second, slow enough to read a price as it passes. */
const TAPE_PIXELS_PER_SECOND = 40;
/** A pill's width on average, for the duration of one loop. */
const PILL_WIDTH_PX = 190;

function Pill({ item }: { item: TapeItem }) {
  const change = item.changePercent === null ? null : parseDecimal(item.changePercent);
  const up = change !== null && change.gte(0);
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <li className="flex shrink-0 items-center gap-2 pr-8 whitespace-nowrap">
      {item.imageUrl !== undefined && (
        // eslint-disable-next-line @next/next/no-img-element -- a 16px logo from Coingecko's CDN
        <img src={item.imageUrl} alt="" width={16} height={16} className="size-4 rounded-full" />
      )}
      <span className="text-[13px] font-semibold text-app-ink">{item.symbol}</span>
      <span className="text-[13px] text-app-ink">
        <CompactPrice value={item.priceUsd} />
      </span>
      {change !== null && item.changePercent !== null && (
        <span
          className={`inline-flex items-center gap-0.5 text-[13px] font-medium tabular-nums ${up ? "text-app-up" : "text-app-down"}`}
        >
          {formatSignedPercent(item.changePercent)}
          <Arrow className="size-3" aria-label={up ? "up over 24 hours" : "down over 24 hours"} />
        </span>
      )}
    </li>
  );
}

/**
 * The Angler terminal's price tape, at the foot of every page from a laptop up: the tokens of this app, priced in
 * their main pools. It scrolls slowly, stops under the pointer and stands still with reduced motion.
 */
export async function TickerTape() {
  // Prices of now: read at request time, never baked into a page at build.
  await connection();
  const { items, provenance } = await readTape().catch(() => ({ items: [], provenance: null }));
  if (items.length === 0 || provenance === null) return null;
  const duration = (items.length * PILL_WIDTH_PX) / TAPE_PIXELS_PER_SECOND;
  return (
    <aside
      aria-label="Prices, 24 hour change, Coingecko"
      className="ticker-tape surface-chrome sticky bottom-0 z-20 hidden h-10 items-center overflow-hidden border-t border-app-hairline bg-app-panel/90 backdrop-blur lg:flex"
    >
      <div className="h-full min-w-0 flex-1 overflow-hidden">
        <ul
          className="ticker-tape-track flex h-full w-max items-center pl-4"
          style={{ animationDuration: `${duration}s` }}
        >
          {[0, 1].map((copy) => (
            // A copy must keep the width of its pills: a copy that shrank let the next one start on top of its last pill.
            <li key={copy} aria-hidden={copy === 1 ? true : undefined} className="flex shrink-0">
              <ul className="flex shrink-0">
                {items.map((item) => (
                  <Pill key={`${copy}-${item.mint}`} item={item} />
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
      <span className="shrink-0 border-l border-app-hairline px-3">
        <SourceChip subject="Prices and 24 hour change" provider={PROVIDERS.coingecko} provenance={provenance} />
      </span>
    </aside>
  );
}
