import { explorerTxUrl } from "@/lib/links";
import { shortAddress } from "@/lib/solana/tokens";
import type { SubmitState } from "@/hooks/use-swap-submit";

type SwapResultProps = {
  state: SubmitState;
};

function SignatureLink({ signature }: { signature: string }) {
  return (
    <a
      href={explorerTxUrl(signature)}
      target="_blank"
      rel="noopener noreferrer"
      className="font-mono underline-offset-2 hover:underline"
      title={signature}
    >
      {shortAddress(signature)}
    </a>
  );
}

export function SwapResult({ state }: SwapResultProps) {
  if (state.status === "error") {
    return (
      <p role="alert" className="text-body text-app-down">
        {state.message}
        {state.signature && (
          <>
            {" "}
            Signature <SignatureLink signature={state.signature} />.
          </>
        )}
      </p>
    );
  }
  if (state.status !== "sent") return null;
  return (
    <p className="text-body text-app-muted">
      Sent to the network. Signature{" "}
      <span className="text-app-ink">
        <SignatureLink signature={state.signature} />
      </span>
      . Open the explorer to see whether it landed.
    </p>
  );
}
