import type { OwnCostState } from "@/lib/pretrade/own-cost";
import { formatBps } from "@/lib/money";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { SourceNote } from "./source-note";

type OwnCostSectionProps = {
  own: OwnCostState;
  buyToken: SwapToken;
};

function Title({ symbol }: { symbol: string }) {
  return <h3 className="text-label font-semibold text-app-ink">Your past cost on {symbol}</h3>;
}

function Message({ symbol, children }: { symbol: string; children: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Title symbol={symbol} />
      <p className="text-label text-app-muted">{children}</p>
    </div>
  );
}

function unpricedText(count: number): string {
  return count === 0
    ? ""
    : ` ${count} ${count === 1 ? "swap is" : "swaps are"} in the report but not priced: no market price, an unreliable one, or an invalid amount.`;
}

/** Every state says what it is, so the reader knows whether the report ran and what it found. */
export function OwnCostSection({ own, buyToken }: OwnCostSectionProps) {
  const { symbol } = buyToken;
  switch (own.status) {
    case "not_applicable":
      return null;
    case "no_wallet":
      return <Message symbol={symbol}>{`Connect a wallet to see what its past swaps of ${symbol} cost.`}</Message>;
    case "loading":
      return <Message symbol={symbol}>Reading your execution report…</Message>;
    case "error":
      return <Message symbol={symbol}>{`Your past cost is unavailable. ${own.message}`}</Message>;
    case "none":
      return (
        <Message symbol={symbol}>
          {`No priced swaps on ${symbol} in this wallet's report (${own.window.from.slice(0, 10)} to ${own.window.to.slice(0, 10)}).${unpricedText(own.unpriced)}`}
        </Message>
      );
    case "ready":
      return (
        <div className="flex flex-col gap-1.5">
          <Title symbol={symbol} />
          <Row label={`Average over ${own.own.swaps} ${own.own.swaps === 1 ? "swap" : "swaps"}`}>
            {formatBps(own.own.costBps)}
          </Row>
          <SourceNote read={own.read}>
            your execution report: total cost over total value in, priced from Coingecko minute candles and Solana
            transactions.
          </SourceNote>
        </div>
      );
  }
}
