import { Badge } from "@/components/ui/badge";
import type { RuleLock } from "@/lib/headline/rule-lock/schema";
import { explorerTxUrl } from "@/lib/shared/links";
import { formatUtcSecond } from "@/lib/shared/format-time";
import { MS_PER_SECOND } from "@/lib/shared/time";

type RuleLockLineProps = {
  lock: RuleLock;
};

const SHORT_HASH = 12;

/** The shell line that recomputes the hash from the rule as the page shows it. */
function verifyCommand(document: string): string {
  return `printf '%s' '${document.replaceAll("'", "'\\''")}' | sha256sum`;
}

/**
 * Whether the rule was fixed on chain before the result: the memo, its time and the hash, and the exact text that was
 * hashed with the line that hashes it again. An unlocked rule says why, and still shows its hash.
 */
export function RuleLockLine({ lock }: RuleLockLineProps) {
  const locked = lock.status === "locked";
  return (
    <div className="flex flex-col gap-1 border-t border-app-hairline pt-2 text-caption">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-app-muted">
        <Badge tone={locked ? "good" : "neutral"}>{locked ? "Rule locked before the result" : "Rule not locked"}</Badge>
        {locked ? (
          <>
            <span>
              Memo confirmed {formatUtcSecond(Math.floor(Date.parse(lock.lockedAt) / MS_PER_SECOND))}
              {lock.reused && ", by an earlier run of the same rule"}
            </span>
            <span className="font-mono text-app-faint" title={lock.hash}>
              sha256 {lock.hash.slice(0, SHORT_HASH)}…
            </span>
            <a
              href={explorerTxUrl(lock.signature)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
            >
              View the memo on Solana
            </a>
          </>
        ) : (
          <span>{lock.reason}</span>
        )}
      </p>
      <details>
        <summary className="cursor-pointer text-app-muted">Check the hash yourself</summary>
        <div className="mt-1 flex flex-col gap-1 text-app-faint">
          <span>The text that was hashed (SHA-256, UTF-8, no line break):</span>
          <code className="block break-all rounded-control bg-app-panel p-2 font-mono">{lock.document}</code>
          <span>Hash it again in a shell, and compare with the memo:</span>
          <code className="block break-all rounded-control bg-app-panel p-2 font-mono">
            {verifyCommand(lock.document)}
          </code>
          <span className="break-all font-mono">sha256 {lock.hash}</span>
        </div>
      </details>
    </div>
  );
}
