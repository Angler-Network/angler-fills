import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import type { SwapButtonView } from "./cost-strip";

export type SwapActionProps = {
  view: SwapButtonView;
  /** The button label while the wallet signs or the quote must be renewed, instead of the cost's own text. */
  busy: boolean;
  expired: boolean;
  disabled: boolean;
  /** True with a loaded quote: on a phone the button then stays at the bottom edge. */
  sticky: boolean;
  note: string | null;
  /** Why the wallet cannot make this swap ("Not enough SOL (balance 0.02)"): the button says it, in place of the cost. */
  blocked: string | null;
  onClick: () => void;
};

/** The swap button under the cost, red with the cost in its text when the guard calls the cost HIGH. */
export function SwapAction({ view, busy, expired, disabled, sticky, note, blocked, onClick }: SwapActionProps) {
  return (
    <div
      className={`flex flex-col gap-3 ${sticky ? "max-lg:sticky max-lg:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-lg:z-10 max-lg:-mx-4 max-lg:bg-app-card max-lg:px-4 max-lg:py-2" : ""}`}
    >
      <Button
        type="button"
        variant={view.danger && blocked === null ? "danger" : "primary"}
        fullWidth
        disabled={disabled}
        onClick={onClick}
      >
        {busy ? "Confirm in your wallet…" : (blocked ?? (expired ? "Refresh quote" : view.text))}
      </Button>
      {note && (
        <Notice size="caption" announce={false}>
          {note}
        </Notice>
      )}
    </div>
  );
}
