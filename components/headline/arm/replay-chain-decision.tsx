import { SourceChip } from "@/components/ui/source-chip";
import { Notice } from "@/components/ui/notice";
import type { TriggerState } from "@/hooks/headline/use-headline-arm";
import { reasonText, verdictSentence } from "@/lib/headline/view/arm/guard-view";
import { PROVIDERS } from "@/lib/shared/links";
import { formatUtcSecond } from "@/lib/shared/format-time";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { ChainStep } from "./chain-step";
import { GuardRows, QuoteRows } from "./decision-inputs";

type ReplayChainDecisionProps = {
  /** The replay of the chain's headline: checking, decided or failed. */
  trigger: Exclude<TriggerState, { status: "idle" }>;
};

const DL = "grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-caption";

/** The last two links of the chain: the Jupiter quote read for the replay, and the guard's decision on it with its inputs. */
export function ReplayChainDecision({ trigger }: ReplayChainDecisionProps) {
  if (trigger.status !== "decided") {
    const text =
      trigger.status === "checking"
        ? "Getting a Jupiter quote and running the guard…"
        : `${trigger.message} Nothing was signed.`;
    return (
      <ChainStep n={4} title="The Jupiter quote and the guard">
        <Notice tone={trigger.status === "error" ? "error" : "muted"} size="caption">
          {text}
        </Notice>
      </ChainStep>
    );
  }
  const { evaluation } = trigger;
  const { guard, quote, quoteProvenance } = evaluation;
  return (
    <>
      <ChainStep n={4} title="The Jupiter quote, read now">
        {quote === null || quoteProvenance === null ? (
          <p className="text-caption text-app-muted">
            No quote was asked for: CoinGecko gave no USDC price, so the rule&apos;s USD size could not be set in USDC.
          </p>
        ) : (
          <>
            <p className="text-caption text-app-muted">
              The replay runs the headline as if Angler had just read it, so the quote is today&apos;s, asked{" "}
              {formatUtcSecond(Math.floor(evaluation.quotedAt / MS_PER_SECOND))}.
            </p>
            <dl className={DL}>
              <QuoteRows evaluation={evaluation} />
            </dl>
            <SourceChip subject="Quote" provider={{ name: "Jupiter" }} provenance={quoteProvenance} />
          </>
        )}
      </ChainStep>
      <ChainStep n={5} title="The guard's decision">
        <p
          role={guard.allowed ? "status" : "alert"}
          className={`text-control font-semibold ${guard.allowed ? "text-app-ink" : "text-app-danger"}`}
        >
          {guard.allowed ? "✓ " : ""}
          {verdictSentence(guard, evaluation.costPoolName)}
        </p>
        {!guard.allowed && (
          <ul className="list-disc pl-5 text-caption text-app-danger">
            {guard.reasons.map((reason) => (
              <li key={reason.kind}>{reasonText(reason, evaluation.costPoolName)}</li>
            ))}
          </ul>
        )}
        <dl className={DL}>
          <GuardRows evaluation={evaluation} />
        </dl>
        <SourceChip
          subject="Guard inputs"
          provider={PROVIDERS.coingecko}
          provenance={evaluation.inputsProvenance}
          detail="pool liquidity is today's value"
        />
        <p className="text-caption text-app-muted">A replay asks no wallet and sends nothing.</p>
      </ChainStep>
    </>
  );
}
