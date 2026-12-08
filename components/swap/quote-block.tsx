"use client";

import { Badge } from "@/components/ui/badge";
import { SourceLine } from "@/components/ui/source-line";
import { useNow } from "@/hooks/use-now";
import type { QuoteState } from "@/hooks/use-swap-quote";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import type { SwapToken } from "@/lib/solana/tokens";
import { MS_PER_SECOND } from "@/lib/time";
import { QuoteDetails } from "./quote-details";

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
  switch (state.status) {
    case "ready": {
      const left = Math.max(0, Math.ceil((state.fetchedAt + maxAgeSeconds * MS_PER_SECOND - now) / MS_PER_SECOND));
      return <Badge tone="live">{`Fresh, ${left} s left`}</Badge>;
    }
    case "expired":
      return <Badge tone="warn">Expired</Badge>;
    case "error":
      return <Badge tone="warn">Failed</Badge>;
    default:
      return <Badge tone="neutral">Refreshing</Badge>;
  }
}

/** The Jupiter quote of the card: what it says, where it was read, when, how long it stays valid, and its state. */
export function QuoteBlock({ state, quote, buyToken, auto, maxAgeSeconds }: QuoteBlockProps) {
  return (
    <section
      aria-label="Jupiter quote"
      className="flex flex-col gap-1.5 rounded-inset border border-app-hairline p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-label font-semibold text-app-ink">Jupiter quote</h3>
        <StateBadge state={state} maxAgeSeconds={maxAgeSeconds} />
      </div>
      {state.status === "ready" && quote !== null && (
        <>
          <QuoteDetails quote={quote} buyToken={buyToken} auto={auto} at={state.fetchedAt} />
          <SourceLine
            subject="Quote"
            provider={JUPITER}
            provenance={state.provenance}
            detail={`valid for ${maxAgeSeconds} s`}
          />
        </>
      )}
      {state.status === "loading" && <p className="text-label text-app-muted">Getting a quote from Jupiter…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-label text-app-down">
          {state.message}
        </p>
      )}
      {state.status === "expired" && (
        <p className="text-label text-app-muted">
          This quote is older than {maxAgeSeconds} s and can no longer be signed. Get a new one before you swap.
        </p>
      )}
    </section>
  );
}
