import { formatTokenAmount } from "@/lib/shared/format";
import type { LatencyToken } from "@/lib/report/ingest/latency-schema";
import { shortAddress } from "@/lib/solana/tokens";

type LatencyTokenCellProps = {
  token: LatencyToken;
  /** The traded token amount, when the swap has a delay cost. */
  amount?: string;
};

export function LatencyTokenCell({ token, amount }: LatencyTokenCellProps) {
  return (
    <td className="px-3 py-2">
      <div className="text-app-ink">
        {token.side === "buy" ? "Bought" : "Sold"} {token.symbol}
      </div>
      {amount !== undefined && (
        <div className="text-caption text-app-muted tabular-nums" title={amount}>
          {formatTokenAmount(amount)}
        </div>
      )}
      <div className="font-mono text-caption text-app-faint" title={token.address}>
        {shortAddress(token.address)}
      </div>
    </td>
  );
}
