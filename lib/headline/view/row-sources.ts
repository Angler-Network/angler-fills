import type { BacktestResponse } from "@/lib/headline/api";
import { readStampText } from "@/lib/format-read-time";
import { formatUtcSecond } from "@/lib/report/view/format-time";
import type { RowSources } from "./trade-row";

/** Where the inputs that every row of a backtest shares were read: the pool liquidity and the SOL price. */
export function rowSources(response: BacktestResponse): RowSources {
  return {
    liquidityRead: readStampText(response.poolProvenance),
    solCandleText: response.sol === null ? null : formatUtcSecond(response.sol.candleTime),
    edge: response.result.edge,
  };
}
