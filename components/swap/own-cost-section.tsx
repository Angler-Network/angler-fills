import { formatRate } from "@/lib/format";
import Link from "next/link";
import type { OwnCostState } from "@/lib/pretrade/own-cost";
import type { SwapToken } from "@/lib/solana/tokens";
import { Row } from "./row";
import { Section } from "./section";
import { SourceNote } from "./source-note";
import { Notice } from "@/components/ui/notice";

type OwnCostSectionProps = {
  own: OwnCostState;
  buyToken: SwapToken;
};

function Message({ symbol, children }: { symbol: string; children: string }) {
  return (
    <Section title={`Your past cost on ${symbol}`}>
      <Notice size="caption" announce={false}>
        {children}
      </Notice>
    </Section>
  );
}

function unpricedText(count: number): string {
  return count === 0
    ? ""
    : ` ${count} ${count === 1 ? "swap is" : "swaps are"} in the report without a price: no market price, an unreliable one, or an invalid amount.`;
}

/** One line under the cost when the wallet has priced swaps of the token; nothing otherwise. */
export function OwnCostLine({ own, buyToken }: OwnCostSectionProps) {
  if (own.status !== "ready") return null;
  const { swaps, costBps } = own.own;
  return (
    <p className="text-caption tabular-nums text-app-muted">
      Your {swaps === 1 ? "swap" : `last ${swaps} swaps`} of {buyToken.symbol} cost {formatRate(costBps)} on average
    </p>
  );
}

/** The full account of the past cost, for Details: what the report read and where it came from. */
export function OwnCostSection({ own, buyToken }: OwnCostSectionProps) {
  const { symbol } = buyToken;
  switch (own.status) {
    case "not_applicable":
      return null;
    case "no_wallet":
      return null;
    case "demo_no_report":
      return (
        <Section title={`Your past cost on ${symbol}`}>
          <Notice size="caption" announce={false}>
            Demo mode has no report for this wallet. Connect a wallet in live mode, or open{" "}
            <Link href="/report" className="underline underline-offset-2">
              the demo wallet report
            </Link>
            .
          </Notice>
        </Section>
      );
    case "loading":
      return <Message symbol={symbol}>Reading your execution report…</Message>;
    case "error":
      return <Message symbol={symbol}>{`Your past cost is unavailable. ${own.message}`}</Message>;
    case "none":
      return own.unpriced === 0 ? null : (
        <Message symbol={symbol}>
          {`No priced swaps on ${symbol} in this wallet's report (${own.window.from.slice(0, 10)} to ${own.window.to.slice(0, 10)}).${unpricedText(own.unpriced)}`}
        </Message>
      );
    case "ready":
      return (
        <Section title={`Your past cost on ${symbol}`}>
          <Row label={`Average over ${own.own.swaps} ${own.own.swaps === 1 ? "swap" : "swaps"}`}>
            {formatRate(own.own.costBps)}
          </Row>
          <SourceNote read={own.read}>
            your execution report: total cost over total value in, valued with Coingecko minute candles and Solana
            transactions.
          </SourceNote>
        </Section>
      );
  }
}
