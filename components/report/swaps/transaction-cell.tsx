import { explorerTxUrl, poolPageUrl } from "@/lib/shared/links";
import { formatUtcSecond } from "@/lib/shared/format-time";
import type { RowSwap } from "@/lib/report/view/swaps/row-types";
import { shortAddress } from "@/lib/solana/tokens";

type TransactionCellProps = {
  swap: Pick<RowSwap, "txSignature" | "timestamp" | "dex" | "poolAddress">;
  /** The Coingecko network of the report: the pool link is a page on it. */
  network: string;
  mostExpensive?: boolean;
};

export function TransactionCell({ swap, network, mostExpensive = false }: TransactionCellProps) {
  return (
    <th scope="row" className="px-3 py-2 text-left font-normal">
      {mostExpensive && <div className="mb-1 text-caption text-app-warn">Most expensive swap</div>}
      <a
        href={explorerTxUrl(swap.txSignature)}
        target="_blank"
        rel="noopener noreferrer"
        title={swap.txSignature}
        aria-label={`${shortAddress(swap.txSignature)}, open the transaction in the explorer (new tab)`}
        className="font-mono text-app-ink underline underline-offset-2"
      >
        {shortAddress(swap.txSignature)}
      </a>
      <div className="text-caption text-app-muted">{formatUtcSecond(swap.timestamp)}</div>
      <div className="text-caption text-app-faint" title={swap.poolAddress}>
        {swap.dex} pool{" "}
        <a
          href={poolPageUrl(network, swap.poolAddress)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${swap.dex} pool ${shortAddress(swap.poolAddress)}, open its candles and liquidity at GeckoTerminal (new tab)`}
          className="text-app-muted underline underline-offset-2"
        >
          {shortAddress(swap.poolAddress)}
        </a>
      </div>
    </th>
  );
}
