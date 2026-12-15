import { GlancePrice } from "@/components/ui/compact-price";
import Link from "next/link";
import { SourceChip } from "@/components/ui/source-chip";
import { TokenLogo } from "@/components/ui/token-logo";
import { formatInteger, formatSignedPercent, formatUsdCompact, NOT_AVAILABLE } from "@/lib/shared/format";
import type { Rule } from "@/lib/headline/types";
import { rulePageUrl } from "@/lib/headline/view/rule/rule-link";
import type { MarketRow } from "@/lib/landing/market-row";
import type { Markets } from "@/lib/landing/markets";
import { PROVIDERS } from "@/lib/shared/links";
import { parseDecimal } from "@/lib/shared/money";
import { HeadlineCell } from "./headline-cell";

type MarketsTableProps = {
  markets: Markets;
  /** The rule each token's link opens: the page's default rule on that token. */
  rule: Omit<Rule, "token">;
};

const HEAD = "px-3 py-2 text-right text-[11px] font-medium text-app-faint first:text-left";
const CELL = "px-3 py-1.5 text-right";

function Change({ percent }: { percent: string | null }) {
  if (percent === null) return <span className="text-app-faint">{NOT_AVAILABLE}</span>;
  const value = parseDecimal(percent);
  const tone = value.gt(0) ? "text-app-up" : value.lt(0) ? "text-app-down" : "text-app-muted";
  return <span className={tone}>{formatSignedPercent(percent)}</span>;
}

function Row({ row, rule }: { row: MarketRow; rule: Omit<Rule, "token"> }) {
  return (
    <tr className="h-12 border-t border-app-hairline hover:bg-app-chip/40">
      <td className="px-3 py-1.5 whitespace-nowrap">
        <Link
          href={rulePageUrl({ ...rule, token: row.address })}
          title={`Backtest the default rule on ${row.symbol}`}
          className="accent-focus group inline-flex items-center gap-2 font-semibold text-app-ink"
        >
          <TokenLogo symbol={row.symbol} imageUrl={row.imageUrl} size="row" />
          <span className="group-hover:underline">{row.symbol}</span>
          {row.stock && (
            <span className="rounded-sm bg-app-chip px-1 py-[2px] text-[10px] leading-none font-semibold tracking-[0.06em] text-app-muted uppercase">
              Stock
            </span>
          )}
        </Link>
      </td>
      <td className={`${CELL} text-app-ink`}>
        <GlancePrice value={row.priceUsd} />
      </td>
      <td className={CELL}>
        <Change percent={row.change24hPercent} />
      </td>
      <td className={`${CELL} text-app-muted`}>{formatUsdCompact(row.liquidityUsd)}</td>
      <td className={`${CELL} text-app-ink`}>
        {row.headlines === null ? NOT_AVAILABLE : formatInteger(row.headlines)}
      </td>
      <td className="w-[44%] max-w-0 px-3 py-1.5">
        <HeadlineCell headline={row.latest} />
      </td>
    </tr>
  );
}

/** The tokens the app offers, as a markets table: each one's main pool figures, its headline count and its latest headline. */
export function MarketsTable({ markets, rule }: MarketsTableProps) {
  if (markets.rows.length === 0) return null;
  return (
    <section aria-labelledby="markets-title" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h2 id="markets-title" className="text-[16px] font-medium tracking-[-0.01em] text-app-ink">
          Tokens with headlines
        </h2>
        {markets.provenance !== null && (
          <SourceChip
            subject="Prices and liquidity"
            provider={PROVIDERS.coingecko}
            provenance={markets.provenance}
            detail="each token's main pool"
          />
        )}
      </div>
      <div className="overflow-x-auto rounded-card border border-app-hairline bg-app-card shadow-card">
        <table aria-labelledby="markets-title" className="w-full text-[12px] tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={HEAD}>
                Token
              </th>
              <th scope="col" className={HEAD}>
                Price
              </th>
              <th scope="col" className={HEAD}>
                24h
              </th>
              <th scope="col" className={HEAD}>
                Liquidity
              </th>
              <th scope="col" className={HEAD} title="Headlines Angler linked to the token in the backtest window">
                Headlines
              </th>
              {/* The rule's headlines: the swap card's news age counts every importance, so it can be newer. */}
              <th scope="col" className={`${HEAD} text-left!`}>
                Latest headline at importance {rule.minImportance} or more (Angler)
              </th>
            </tr>
          </thead>
          <tbody>
            {markets.rows.map((row) => (
              <Row key={row.address} row={row} rule={rule} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
