import { explorerTxUrl } from "@/lib/shared/links";
import { shortAddress } from "@/lib/solana/tokens";
import type { SubmitState } from "@/hooks/swap/use-swap-submit";
import { Notice } from "@/components/ui/notice";

type SwapResultProps = {
  state: SubmitState;
};

function SignatureLink({ signature }: { signature: string }) {
  return (
    <a
      href={explorerTxUrl(signature)}
      target="_blank"
      rel="noopener noreferrer"
      className="font-mono underline underline-offset-2"
      title={signature}
    >
      {shortAddress(signature)}
    </a>
  );
}

export function SwapResult({ state }: SwapResultProps) {
  if (state.status === "error") {
    return (
      <Notice tone="error">
        {state.message}
        {state.signature && (
          <>
            {" "}
            Signature <SignatureLink signature={state.signature} />.
          </>
        )}
      </Notice>
    );
  }
  if (state.status !== "sent") return null;
  return (
    <p className="text-control text-app-muted">
      Swap sent. Signature{" "}
      <span className="text-app-ink">
        <SignatureLink signature={state.signature} />
      </span>
      . Open the explorer for the result.
    </p>
  );
}
