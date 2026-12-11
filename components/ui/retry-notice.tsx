import { Button } from "./button";
import { Notice } from "./notice";

type RetryNoticeProps = {
  message: string;
  /** Asks again for the same read. Without it the notice is only the message. */
  onRetry: (() => void) | undefined;
};

/** A failed read with the way to ask again: the message ends with what to do, and the button does it. */
export function RetryNotice({ message, onRetry }: RetryNoticeProps) {
  return (
    <div className="flex flex-col items-center gap-2">
      <Notice tone="error">{message}</Notice>
      {onRetry && (
        <Button variant="secondary" type="button" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
