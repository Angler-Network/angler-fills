"use client";

import { Badge } from "@/components/ui/badge";
import { SourceChip } from "@/components/ui/source-chip";
import { useNow } from "@/hooks/use-now";
import type { QuoteState } from "@/hooks/swap/use-swap-quote";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { SwapToken } from "@/lib/solana/tokens";
import { quoteBadge } from "@/lib/swap/quote/quote-badge";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { QuoteDetails } from "./quote-details";
import { Notice } from "@/components/ui/notice";

const COUNTDOWN_TICK_MS = MS_PER_SECOND;
const JUPITER = { name: "Jupiter" } as const;

type QuoteBlockProps = {
  state: QuoteState;
  /** The quote the card would sign: a ready quote that answers the form. */
  quote: JupiterQuote | null;
  buyToken: SwapToken;
  /** True when the user left Max slippage on Auto. */
  auto: boolean;
  /** A loaded quote cannot be signed after this age. */
  maxAgeSeconds: number;
};

function StateBadge({ state, maxAgeSeconds }: Pick<QuoteBlockProps, "state" | "maxAgeSeconds">) {
  const now = useNow(COUNTDOWN_TICK_MS);
  const { tone, text } = quoteBadge(state, maxAgeSeconds, now);
  return <Badge tone={tone}>{text}</Badge>;
}

/** The Jupiter quote of the card: what it says, where it was read, when, how long it stays valid, and its state. */
export function QuoteBlock({ state, quote, buyToken, auto, maxAgeSeconds }: QuoteBlockProps) {
  return (
    <section
      aria-label="Jupiter quote"
      className="flex flex-col gap-1.5 rounded-inset border border-app-hairline p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-caption font-semibold text-app-ink">Jupiter quote</h3>
        <StateBadge state={state} maxAgeSeconds={maxAgeSeconds} />
      </div>
      {state.status === "ready" && quote !== null && (
        <>
          <QuoteDetails quote={quote} buyToken={buyToken} auto={auto} at={state.fetchedAt} />
          <SourceChip
            subject="Quote"
            provider={JUPITER}
            provenance={state.provenance}
            detail={`valid for ${maxAgeSeconds} s`}
          />
        </>
      )}
      {state.status === "loading" && (
        <Notice size="caption" announce={false}>
          Getting a quote from Jupiter…
        </Notice>
      )}
      {state.status === "error" && (
        <Notice tone="error" size="caption">
          {state.message}
        </Notice>
      )}
      {state.status === "expired" && (
        <Notice size="caption" announce={false}>
          This quote is older than {maxAgeSeconds} s and can no longer be signed. Get a new one before you swap.
        </Notice>
      )}
    </section>
  );
}
