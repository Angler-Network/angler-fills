import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

const TONES = {
  /** Nothing to show yet, or nothing here. */
  neutral: "bg-app-chip text-app-muted",
  /** A read that failed. */
  danger: "bg-app-danger/10 text-app-danger",
} as const;

type StateFrameProps = {
  icon: LucideIcon;
  title: string;
  /** One sentence: what happened and the next step. */
  children: ReactNode;
  tone?: keyof typeof TONES;
  /** At most one action: a button or a link. */
  action?: ReactNode;
  /** `alert` for an error, `status` for an empty answer. */
  role?: "alert" | "status";
  /** The heading level of the title in the page. */
  heading?: "h1" | "h2" | "h3";
  /** Inside a panel or a list (a chart, a dropdown): no card of its own, less space. */
  compact?: boolean;
};

/**
 * An empty, error or not-found state, as Angler's apps draw it: a card with a soft accent glow, an icon tile, a title,
 * one line and at most one action. The rest of the page keeps rendering around it.
 */
export function StateFrame({
  icon: Icon,
  title,
  children,
  tone = "neutral",
  action,
  role = "status",
  heading: Heading = "h2",
  compact = false,
}: StateFrameProps) {
  return (
    <section
      role={role}
      className={`relative flex flex-col items-center overflow-hidden text-center ${
        compact ? "gap-2 px-4 py-5" : "gap-4 rounded-card border border-app-hairline bg-app-card px-6 py-10 shadow-card"
      }`}
    >
      {!compact && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_30%,rgb(var(--app-accent)/0.10),transparent_70%)]"
        />
      )}
      <span
        aria-hidden
        className={`relative grid place-items-center rounded-inset ${compact ? "size-9" : "size-11"} ${TONES[tone]}`}
      >
        <Icon className={compact ? "size-4" : "size-5"} />
      </span>
      <div className="relative flex max-w-sm flex-col gap-1">
        <Heading className="text-setting-title text-app-ink">{title}</Heading>
        <div className="text-control text-app-muted">{children}</div>
      </div>
      {action !== undefined && <div className="relative">{action}</div>}
    </section>
  );
}
