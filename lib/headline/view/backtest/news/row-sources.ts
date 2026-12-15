import type { BacktestResponse } from "@/lib/headline/schema/api";
import { readStampText } from "@/lib/shared/format-read-time";
import { formatUtcSecond } from "@/lib/shared/format-time";
import type { RowSources } from "../../trades/trade-row";

/** Where the inputs that every row of a backtest shares were read: the pool liquidity and the SOL price. */
export function rowSources(response: BacktestResponse): RowSources {
  return {
    liquidityRead: readStampText(response.poolProvenance),
    costPoolName:
      response.costPool.dex === null ? response.costPool.name : `${response.costPool.name}, ${response.costPool.dex}`,
    quoteRead:
      response.quoteCheck.quote.status === "read" ? readStampText(response.quoteCheck.quote.quoteProvenance) : null,
    solCandleText: response.sol === null ? null : formatUtcSecond(response.sol.candleTime),
    edge: response.result.edge,
  };
}
