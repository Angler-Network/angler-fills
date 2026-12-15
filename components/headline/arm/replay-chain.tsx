import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { JsonLink } from "@/components/ui/json-link";
import { NewsRow } from "@/components/headline/arm/news-row";
import { Notice } from "@/components/ui/notice";
import { SourceChip } from "@/components/ui/source-chip";
import type { TriggerState } from "@/hooks/headline/use-headline-arm";
import { backtestUrl, type BacktestResponse } from "@/lib/headline/schema/api";
import { type ArmNews, guardUrl } from "@/lib/headline/arm/api";
import { coinMatchText, type StepReplay, tradeOf } from "@/lib/headline/view/arm/replay-chain";
import { rowSources } from "@/lib/headline/view/backtest/news/row-sources";
import { tradeRowView } from "@/lib/headline/view/trades/trade-row";
import { PROVIDERS } from "@/lib/shared/links";
import { formatUtcIso } from "@/lib/shared/format-time";
import { ChainStep } from "./chain-step";
import { ReplayChainDecision } from "./replay-chain-decision";

type ReplayChainProps = {
  /** What the page does with its backtest: wait for it, replay its newest priced headline, or say why not. */
  step: StepReplay;
  /** The backtest the headline and its candles come from. Null until it is read. */
  response: BacktestResponse | null;
  /** The replay on screen. */
  trigger: TriggerState;
  busy: boolean;
  /** Replays the newest priced headline again. */
  onReplay: () => void;
};

type HeadlineStepsProps = { response: BacktestResponse; item: ArmNews };

/** The first three links: the headline and when Angler read it, why it counts for the token, and its two candles. */
function HeadlineSteps({ response, item }: HeadlineStepsProps) {
  const trade = tradeOf(response, String(item.id));
  const article = response.articles[String(item.id)];
  const row = trade === undefined ? null : tradeRowView(trade, article, rowSources(response));
  const { pool, result } = response;
  const notATrade = (
    <p className="text-caption text-app-muted">
      This headline is not among the trades of the backtest on this page, so the page has no match or candles to show
      for it.
    </p>
  );
  return (
    <>
      <ChainStep n={1} title="The headline">
        <NewsRow {...item} importance={item.importanceScore} meta={`Published ${formatUtcIso(item.publishedAt)}`}>
          <p className="mt-1.5 text-[11px] text-app-muted">
            Importance {item.importanceScore}, at or above the rule&apos;s {result.rule.minImportance}. Angler read it{" "}
            {formatUtcIso(item.ingestedAt)}: the backtest and the replay count it from then, never from its publication.
          </p>
        </NewsRow>
        <SourceChip subject="News" provider={PROVIDERS.angler} provenance={response.newsProvenance} />
      </ChainStep>
      <ChainStep n={2} title={`Why it counts for ${response.token.symbol}`}>
        {trade === undefined ? (
          notATrade
        ) : (
          <p className="text-caption text-app-muted">{coinMatchText(response, item.coins)}</p>
        )}
      </ChainStep>
      <ChainStep n={3} title="The CoinGecko minute candles">
        {row?.entry == null || row.exit === null ? (
          <p className="text-caption text-app-muted">The backtest has no entry and exit candle for this headline.</p>
        ) : (
          <dl className="grid gap-2 text-caption sm:grid-cols-2">
            <div className="flex flex-col gap-0.5">
              <dt className="text-app-muted">Entry: the close of the candle that opens {row.entry.timeText}</dt>
              <dd className="tabular-nums text-app-ink">
                {row.entry.priceText}
                {row.entryWaitText !== null && (
                  <span className="block text-app-muted">It opens {row.entryWaitText} after Angler read the news.</span>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-app-muted">Exit: the close of the candle that opens {row.exit.timeText}</dt>
              <dd className="tabular-nums text-app-ink">
                {row.exit.priceText}
                <span className="block text-app-muted">
                  The first candle after the {result.rule.holdingMinutes} min hold.
                </span>
              </dd>
            </div>
          </dl>
        )}
        <p className="text-caption text-app-muted">
          Candles of the {pool.name} pool: <span className="break-all font-mono text-app-faint">{pool.address}</span>
        </p>
        <SourceChip
          subject="Candles"
          provider={PROVIDERS.coingecko}
          provenance={response.provenance}
          detail="pool minute OHLCV"
        />
      </ChainStep>
    </>
  );
}

/** The line in place of the steps before the replay has its headline. */
function waitText(trigger: TriggerState): string {
  if (trigger.status === "checking") return "Replaying the newest headline…";
  if (trigger.status === "error") return `${trigger.message} Nothing was signed.`;
  return "The replay has not run yet.";
}

/**
 * One headline of the rule's backtest replayed step by step on one screen: the article and when Angler read it, why it
 * counts for the token, its entry and exit candles, the Jupiter quote read for the replay, the guard's decision, and the
 * JSON answers behind them. Each step names its source and its time. Nothing is sent.
 */
export function ReplayChain({ step, response, trigger, busy, onReplay }: ReplayChainProps) {
  const item = trigger.status === "idle" ? null : trigger.item;
  return (
    <Card titleId="replay-chain-title" title="One headline, step by step">
      <p className="text-control text-app-muted">
        The newest headline of this rule&apos;s backtest that has both candles, run through the matcher, a Jupiter quote
        and the cost guard as if Angler had just read it. Nothing is sent, and no wallet is needed.
      </p>
      {step.kind === "wait" && <Notice>Running the backtest of the rule…</Notice>}
      {step.kind === "blocked" && <Notice>{step.text}</Notice>}
      {step.kind === "ready" && response !== null && (
        <>
          {item === null ? (
            <Notice tone={trigger.status === "error" ? "error" : "muted"}>{waitText(trigger)}</Notice>
          ) : (
            <ol className="flex flex-col gap-3">
              <HeadlineSteps response={response} item={item} />
              {trigger.status !== "idle" && <ReplayChainDecision trigger={trigger} />}
              <ChainStep n={6} title="The JSON answers">
                <p className="text-caption text-app-muted">
                  The backtest, with the article, the trade and its candles:{" "}
                  <JsonLink href={backtestUrl(response.result.rule)} subject="backtest" />
                </p>
                <p className="text-caption text-app-muted">
                  The guard&apos;s inputs, the pool and the prices:{" "}
                  <JsonLink href={guardUrl(response.result.rule.token)} subject="guard inputs" />
                </p>
              </ChainStep>
            </ol>
          )}
          {(trigger.status === "idle" || trigger.status === "error") && (
            <div>
              <Button type="button" variant="secondary" disabled={busy} onClick={onReplay}>
                Replay the newest headline
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
