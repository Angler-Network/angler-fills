import { Badge } from "./badge";

type ModeBadgeProps = {
  demoMode: boolean;
};

/** Whether the page shows live data or the recorded fixtures. Every screen has it next to its title. */
export function ModeBadge({ demoMode }: ModeBadgeProps) {
  return demoMode ? (
    <Badge
      tone="neutral"
      title="Demo mode: every figure comes from the recording made with the fixtures, not from now."
    >
      Demo: recorded
    </Badge>
  ) : (
    <Badge tone="live" title="Live mode: every figure is read from its provider while you use the page.">
      Live
    </Badge>
  );
}
