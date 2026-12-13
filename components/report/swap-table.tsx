"use client";

import { Fragment, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/links";
import type { ReportRow, WalletReport } from "@/lib/report/ingest/report-schema";
import { pageSwapRows, SWAP_LINES_PAGE_SIZE } from "@/lib/report/view/paging";
import { rpcLimitedText } from "@/lib/report/view/source-notes";
import { groupLegs, sortGroups, type SwapOrder } from "@/lib/report/view/swap-groups";
import { LINE_COLUMNS, LINE_HEADINGS, LINE_NUMERIC, SwapLine } from "./swap-line";
import { SwapDetail } from "./swap-detail";

type SwapTableProps = {
  rows: readonly ReportRow[];
  /** The swap that cost the most: its line is marked. */
  mostExpensive: ReportRow | null;
  provenance: WalletReport["provenance"];
  network: string;
  /** The symbol of each token mint that Coingecko names. */
  symbols: WalletReport["tokenSymbols"];
  /** Transactions whose fee the RPC did not serve: the fee line says so. */
  transactionsRpcLimited: number;
};

const ORDERS: readonly { order: SwapOrder; label: string }[] = [
  { order: "cost", label: "Cost" },
  { order: "time", label: "Time" },
];

function ShowMore({
  shown,
  total,
  noun,
  onMore,
  onAll,
}: {
  shown: number;
  total: number;
  noun: string;
  onMore: () => void;
  onAll: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-caption text-app-muted">
      <span>
        Showing {shown} of {total} {noun}
      </span>
      <button type="button" className="underline underline-offset-2" onClick={onMore}>
        Show {Math.min(SWAP_LINES_PAGE_SIZE, total - shown)} more
      </button>
      <button type="button" className="underline underline-offset-2" onClick={onAll}>
        Show all
      </button>
    </div>
  );
}

/** Every transaction in one line; a click opens the inputs of its cost. The legs of a route are one line with a chip. */
export function SwapTable({
  rows,
  mostExpensive,
  provenance,
  network,
  symbols,
  transactionsRpcLimited,
}: SwapTableProps) {
  const [order, setOrder] = useState<SwapOrder>("cost");
  const [shown, setShown] = useState(SWAP_LINES_PAGE_SIZE);
  const [shownUnpriced, setShownUnpriced] = useState(SWAP_LINES_PAGE_SIZE);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const groups = useMemo(() => sortGroups(groupLegs(rows), order), [rows, order]);
  const page = pageSwapRows(groups, shown, shownUnpriced);
  const toggle = (signature: string) => {
    const next = new Set(open);
    if (!next.delete(signature)) next.add(signature);
    setOpen(next);
  };
  return (
    <Card gap="none" titleId="swaps-title" title="Swaps">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1.5 text-caption text-app-muted">
          <span id="swap-order-label">Sort by</span>
          <div role="group" aria-labelledby="swap-order-label" className="flex gap-1">
            {ORDERS.map((item) => (
              <button
                key={item.order}
                type="button"
                aria-pressed={order === item.order}
                onClick={() => setOrder(item.order)}
                className={`rounded-control px-2 py-0.5 ${order === item.order ? "bg-app-selected text-app-ink" : "bg-app-chip"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <SourceChip
          subject="Fill, market price and pool liquidity"
          provider={PROVIDERS.coingecko}
          provenance={provenance.coingecko}
        />
        <SourceChip
          subject="Network fee"
          provider={{ name: "Solana" }}
          provenance={provenance.solana}
          detail={rpcLimitedText(transactionsRpcLimited)}
        />
      </div>
      <DataTable
        scrollLabel="Swap list, scrolls sideways"
        labelledBy="swaps-title"
        headings={LINE_HEADINGS}
        numeric={LINE_NUMERIC}
        compact
        cardsOnPhone
      >
        {page.visible.map((group, index) => (
          <Fragment key={group.signature}>
            {index === page.unpricedFrom && page.unpricedCount > 0 && (
              <tr>
                <th
                  colSpan={LINE_COLUMNS}
                  scope="rowgroup"
                  className="px-3 pb-1 pt-4 text-left text-caption font-normal text-app-muted"
                >
                  {page.unpricedCount} {page.unpricedCount === 1 ? "swap" : "swaps"} without a priced cost, not in the
                  totals
                </th>
              </tr>
            )}
            <SwapLine
              group={group}
              symbols={symbols}
              expanded={open.has(group.signature)}
              detailId={`swap-detail-${group.signature}`}
              highlighted={mostExpensive !== null && group.legs.includes(mostExpensive)}
              onToggle={() => toggle(group.signature)}
            />
            {open.has(group.signature) && (
              <tr id={`swap-detail-${group.signature}`} className="max-md:block">
                <td colSpan={LINE_COLUMNS} className="px-3 pb-3 max-md:block max-md:overflow-x-auto max-md:px-0">
                  <SwapDetail
                    legs={group.legs}
                    mostExpensive={mostExpensive}
                    network={network}
                    symbols={symbols}
                    label={`Inputs of the swap at ${group.signature}`}
                  />
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </DataTable>
      {page.hidden > 0 && (
        <ShowMore
          shown={shown}
          total={page.pricedCount}
          noun="swaps with a price"
          onMore={() => setShown(shown + SWAP_LINES_PAGE_SIZE)}
          onAll={() => setShown(page.pricedCount)}
        />
      )}
      {page.hiddenUnpriced > 0 && (
        <ShowMore
          shown={shownUnpriced}
          total={page.unpricedCount}
          noun="swaps without a cost"
          onMore={() => setShownUnpriced(shownUnpriced + SWAP_LINES_PAGE_SIZE)}
          onAll={() => setShownUnpriced(page.unpricedCount)}
        />
      )}
    </Card>
  );
}
