import { explorerTxUrl } from "@/lib/links";
import { formatUtcSecond } from "@/lib/report/view/format-time";
import type { RowSwap } from "@/lib/report/view/row-types";
import { shortAddress } from "@/lib/solana/tokens";

type TransactionCellProps = {
  swap: Pick<RowSwap, "txSignature" | "timestamp" | "dex" | "poolAddress">;
  mostExpensive?: boolean;
};

export function TransactionCell({ swap, mostExpensive = false }: TransactionCellProps) {
  return (
    <th scope="row" className="px-3 py-2 text-left font-normal">
      {mostExpensive && <div className="mb-1 text-label text-app-down">Most expensive swap</div>}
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
      <div className="text-label text-app-muted">{formatUtcSecond(swap.timestamp)}</div>
      <div className="text-label text-app-faint" title={swap.poolAddress}>
        {swap.dex} pool {shortAddress(swap.poolAddress)}
      </div>
    </th>
  );
}
