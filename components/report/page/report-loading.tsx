import { Card } from "@/components/ui/card";
import { ModeBadge } from "@/components/ui/mode-badge";
import type { ReportProgress } from "@/lib/report/schema/progress";
import { type ProgressStep, progressLine, progressSteps } from "@/lib/report/view/progress-steps";
import { ReportSkeleton } from "./report-skeleton";

type ReportLoadingProps = {
  wallet: string;
  demoMode: boolean;
  /** What the server says the build is doing; null until it first answers. */
  progress: ReportProgress | null;
};

const MARKS: Record<ProgressStep["state"], string> = {
  done: "text-app-ink",
  active: "text-app-ink",
  pending: "text-app-faint",
};

function StepMark({ state }: { state: ProgressStep["state"] }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className={`mt-0.5 size-3 shrink-0 ${MARKS[state]}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {state === "done" && <path d="M2 6.5 4.8 9 10 3" />}
      {state === "active" && <circle cx="6" cy="6" r="3" fill="currentColor" />}
      {state === "pending" && <circle cx="6" cy="6" r="2.8" />}
    </svg>
  );
}

/** The frame of a loaded report (title, mode, wallet), the steps of the build with their counts, and the shape of the result. */
export function ReportLoading({ wallet, demoMode, progress }: ReportLoadingProps) {
  const steps = progressSteps(progress);
  return (
    <div className="flex flex-col gap-4">
      <Card gap="three" titleId="report-loading-title">
        <div className="flex items-center gap-2">
          <h1 id="report-loading-title" className="text-setting-title">
            Execution report
          </h1>
          <ModeBadge demoMode={demoMode} />
        </div>
        <p className="break-all font-mono text-control text-app-muted">{wallet}</p>
        <p role="status" className="text-control">
          {progressLine(steps)}
        </p>
        <ol aria-label="Steps of the report" className="flex flex-col gap-1.5 text-control">
          {steps.map((step) => (
            <li key={step.id} className="flex items-start gap-2">
              <StepMark state={step.state} />
              <span className={step.state === "pending" ? "text-app-faint" : "text-app-ink"}>
                {step.label}
                {step.detail !== null && <span className="text-app-muted tabular-nums"> · {step.detail}</span>}
              </span>
              <span className="sr-only">
                {step.state === "done" ? " (done)" : step.state === "active" ? " (in progress)" : " (not started)"}
              </span>
            </li>
          ))}
        </ol>
      </Card>
      <ReportSkeleton />
    </div>
  );
}
