import type { Rule } from "@/lib/headline/types";

/**
 * The trigger the page shows: the last one, while the rule it was checked for is still the rule of the page. A rule
 * that is run again (a new size from Try a size that blocks, or any edit) is a new object, and a decision checked
 * for the old one would show the new size over the old cost, so the page shows none until the next trigger. A trigger
 * whose swap the wallet is signing stays, whatever the rule.
 */
export function shownTrigger<T extends { status: string }>(
  trigger: T,
  checkedFor: Rule | null,
  rule: Rule | null,
  signing: boolean,
): T | { status: "idle" } {
  if (trigger.status === "idle" || signing || checkedFor === rule) return trigger;
  return { status: "idle" };
}
