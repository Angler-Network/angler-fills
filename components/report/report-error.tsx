"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { StateFrame } from "@/components/ui/state-frame";
import { useNow } from "@/hooks/use-now";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModeBadge } from "@/components/ui/mode-badge";

type ReportErrorProps = {
  wallet: string;
  demoMode: boolean;
  /** The reason in words, as the server or the page's own text says it. */
  message: string;
  /** When the page asks again on its own (ms since the epoch): the message then counts down to it. */
  retryAt?: number | undefined;
  onRetry: () => void;
};

const TICK_MS = MS_PER_SECOND;

/** The seconds to the automatic retry. Outside the alert, so a screen reader hears the refusal once and not every second; its timer runs only while there is a retry to wait for. */
function RetryCountdown({ retryAt }: { retryAt: number }) {
  const now = useNow(TICK_MS);
  const seconds = Math.ceil((retryAt - now) / MS_PER_SECOND);
  return (
    <p className="text-control tabular-nums text-app-muted">
      {seconds > 0 ? `The page tries again in ${seconds} s.` : "Trying again…"}
    </p>
  );
}

/** The frame of a loaded report (title, mode, wallet) around the reason a report could not be had, with a retry. */
export function ReportError({ wallet, demoMode, message, retryAt, onRetry }: ReportErrorProps) {
  return (
    <Card gap="three" titleId="report-error-title">
      <div className="flex items-center gap-2">
        <h1 id="report-error-title" className="text-setting-title">
          Execution report
        </h1>
        <ModeBadge demoMode={demoMode} />
      </div>
      <p className="break-all font-mono text-control text-app-muted">{wallet}</p>
      <StateFrame
        icon={TriangleAlert}
        tone="danger"
        role="alert"
        title="The report could not be loaded"
        action={
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Button type="button" variant="secondary" onClick={onRetry}>
              Try again
            </Button>
            <Link href="/report" className="text-control text-app-muted underline underline-offset-2">
              Back to the report page
            </Link>
          </div>
        }
      >
        {message}
      </StateFrame>
      {retryAt !== undefined && <RetryCountdown retryAt={retryAt} />}
    </Card>
  );
}
