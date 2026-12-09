import { Card } from "@/components/ui/card";
import { ModeBadge } from "@/components/ui/mode-badge";

type ReportLoadingProps = {
  wallet: string;
  demoMode: boolean;
};

/** The frame of a loaded report (title, mode, wallet), so the page says which wallet is read and does not jump when the report arrives. */
export function ReportLoading({ wallet, demoMode }: ReportLoadingProps) {
  return (
    <Card gap="three" titleId="report-loading-title">
      <div className="flex items-center gap-2">
        <h1 id="report-loading-title" className="text-title">
          Execution report
        </h1>
        <ModeBadge demoMode={demoMode} />
      </div>
      <p className="break-all font-mono text-body text-app-muted">{wallet}</p>
      <p role="status" className="text-body text-app-muted">
        Reading the wallet&apos;s swaps and pricing each one against the market. This can take a minute.
      </p>
    </Card>
  );
}
