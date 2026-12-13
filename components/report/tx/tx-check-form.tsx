import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";

type TxCheckFormProps = {
  /** What the field got when it was not a signature: the field keeps it and says so. */
  invalidText: string | null;
  /** A swap signature to try, or null for none. */
  sample: string | null;
};

/** "Check one transaction": a pasted signature opens its report. A plain GET form, so it works before the page has loaded. */
export function TxCheckForm({ invalidText, sample }: TxCheckFormProps) {
  return (
    <div className="flex flex-col gap-2">
      <form method="get" action="/report/tx" className="flex max-w-xl flex-wrap gap-2">
        <label htmlFor="tx-signature" className="sr-only">
          Transaction signature
        </label>
        <input
          id="tx-signature"
          name="signature"
          type="text"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste a swap transaction signature"
          defaultValue={invalidText ?? ""}
          aria-invalid={invalidText !== null}
          aria-describedby={invalidText === null ? undefined : "tx-signature-error"}
          className="h-10 min-w-0 flex-1 rounded-inset border border-app-field-border bg-app-field px-3 font-mono text-control text-app-ink accent-focus placeholder:font-sans placeholder:text-app-faint"
        />
        <Button type="submit" variant="secondary">
          Check transaction
        </Button>
      </form>
      {invalidText !== null && (
        <div id="tx-signature-error">
          <Notice tone="error">
            This is not a transaction signature. Paste the signature of a Solana transaction, 86 to 88 characters.
          </Notice>
        </div>
      )}
      {sample !== null && (
        <p className="text-caption text-app-muted">
          <Link href={`/report/tx/${sample}`} className="underline underline-offset-2 hover:text-app-ink">
            Try a sample
          </Link>
          : one real swap, read and priced as any other.
        </p>
      )}
    </div>
  );
}
