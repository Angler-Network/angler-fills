import { type OrderMoments, useOrderTimeline } from "@/hooks/headline/use-order-timeline";
import { PROVIDERS } from "@/lib/shared/links";
import { Notice } from "@/components/ui/notice";
import { SourceChip } from "@/components/ui/source-chip";
import { OrderTimeline } from "../trades/order-timeline";

/** The timeline of a trigger: the news times, the match and the send as the page recorded them, and the landing from the chain. */
export function TriggerTimeline(moments: OrderMoments) {
  const state = useOrderTimeline(moments);
  if (state.status === "loading" || state.status === "idle") {
    return <Notice size="caption">Reading the pool&apos;s candles for each moment…</Notice>;
  }
  if (state.status === "error") return <Notice size="caption">{state.message}</Notice>;
  const { steps, pool, provenance } = state.data;
  return (
    <div className="flex flex-col gap-2">
      <OrderTimeline
        steps={steps}
        priceSource={
          pool === null ? "no pool (the token has none)" : `the ${pool.name} pool's minute candles (CoinGecko)`
        }
      />
      {provenance.mode === "demo" && (
        <p className="text-caption text-app-muted">
          Demo mode recorded candles for the backtest only, so the moments of a replay have no price here. Live, each
          moment is priced from the pool&apos;s candles.
        </p>
      )}
      <SourceChip subject="Prices of the moments" provider={PROVIDERS.coingecko} provenance={provenance} />
    </div>
  );
}
