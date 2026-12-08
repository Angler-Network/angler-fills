import { explorerTxUrl } from "@/lib/links";
import { shortAddress } from "@/lib/solana/tokens";
import type { SubmitState } from "@/hooks/use-swap-submit";

type SwapResultProps = {
  state: SubmitState;
};

export function SwapResult({ state }: SwapResultProps) {
  if (state.status === "error") {
    return (
      <p role="alert" className="text-body text-app-down">
        {state.message}
      </p>
    );
  }
  if (state.status !== "sent") return null;
  return (
    <p className="text-body text-app-muted">
      Sent to the network. Signature{" "}
      <a
        href={explorerTxUrl(state.signature)}
        target="_blank"
        rel="noopener noreferrer"
        className="font-mono text-app-ink underline-offset-2 hover:underline"
        title={state.signature}
      >
        {shortAddress(state.signature)}
      </a>
      . Open the explorer to see whether it landed.
    </p>
  );
}
