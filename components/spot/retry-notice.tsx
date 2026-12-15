import { TriangleAlert } from "lucide-react";
import { Button } from "../ui/button";
import { StateFrame } from "../ui/state-frame";

type RetryNoticeProps = {
  message: string;
  /** Asks again for the same read. Without it the notice is only the message. */
  onRetry: (() => void) | undefined;
};

/** A failed read with the way to ask again, in the state frame: the message ends with what to do, and the button does it. */
export function RetryNotice({ message, onRetry }: RetryNoticeProps) {
  return (
    <StateFrame
      compact
      icon={TriangleAlert}
      tone="danger"
      role="alert"
      heading="h3"
      title="This read failed"
      action={
        onRetry && (
          <Button variant="secondary" type="button" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    >
      {message}
    </StateFrame>
  );
}
