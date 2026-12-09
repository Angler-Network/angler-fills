import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModeBadge } from "@/components/ui/mode-badge";

type ReportErrorProps = {
  wallet: string;
  demoMode: boolean;
  /** The reason in words, as the server or the page's own text says it. */
  message: string;
  onRetry: () => void;
};

/** The frame of a loaded report (title, mode, wallet) around the reason a report could not be had, with a retry. */
export function ReportError({ wallet, demoMode, message, onRetry }: ReportErrorProps) {
  return (
    <Card gap="three" titleId="report-error-title">
      <div className="flex items-center gap-2">
        <h1 id="report-error-title" className="text-title">
          Execution report
        </h1>
        <ModeBadge demoMode={demoMode} />
      </div>
      <p className="break-all font-mono text-body text-app-muted">{wallet}</p>
      <div role="alert" className="flex flex-col gap-1">
        <p className="text-title text-app-down">The report could not be loaded</p>
        <p className="text-body text-app-muted">{message}</p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="button" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
        <Link href="/report" className="text-body text-app-muted underline underline-offset-2">
          Back to the report page
        </Link>
      </div>
    </Card>
  );
}
