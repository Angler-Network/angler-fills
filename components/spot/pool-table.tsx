import type { PoolView } from "@/lib/spot/api";
import { formatTokenPrice, formatUsdCompact } from "@/lib/spot/format";
import { tokenPriceUsd } from "@/lib/spot/pools";

type PoolTableProps = {
  pools: readonly PoolView[];
  /** The token on screen: the price column shows its side of each pool. */
  tokenAddress: string;
  selectedAddress: string | undefined;
  onSelect: (pool: PoolView) => void;
};

const head = "px-2 py-1.5 text-left text-label font-medium text-app-faint";
const cell = "px-2 py-2 text-body tabular-nums text-app-ink";

export function PoolTable({ pools, tokenAddress, selectedAddress, onSelect }: PoolTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] border-collapse">
        <thead>
          <tr className="border-b border-app-hairline">
            <th className={head}>Pool</th>
            <th className={head}>Venue</th>
            <th className={`${head} text-right`}>Price</th>
            <th className={`${head} text-right`}>Liquidity</th>
            <th className={`${head} text-right`}>24h volume</th>
          </tr>
        </thead>
        <tbody>
          {pools.map((pool) => (
            <tr
              key={pool.address}
              aria-selected={pool.address === selectedAddress}
              className={`border-b border-app-hairline last:border-b-0 hover:bg-app-hover ${
                pool.address === selectedAddress ? "bg-app-selected" : ""
              }`}
            >
              <td className={cell}>
                <button type="button" onClick={() => onSelect(pool)} className="text-left text-app-ink hover:underline">
                  {pool.name}
                </button>
              </td>
              <td className={`${cell} text-app-muted`}>{pool.dex?.name ?? "Unknown"}</td>
              <td className={`${cell} text-right`}>{formatTokenPrice(tokenPriceUsd(pool, tokenAddress))}</td>
              <td className={`${cell} text-right`}>{formatUsdCompact(pool.reserveInUsd)}</td>
              <td className={`${cell} text-right`}>{formatUsdCompact(pool.volumeH24Usd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
