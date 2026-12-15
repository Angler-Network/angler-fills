import type { ReactNode } from "react";

type ChainStepProps = {
  /** The step's place in the chain, from the headline to the decision. */
  n: number;
  title: string;
  children: ReactNode;
};

/** One link of the replay's chain: its number, what it is, and its figures with their source and time. */
export function ChainStep({ n, title, children }: ChainStepProps) {
  return (
    <li className="flex min-w-0 flex-col gap-1.5 border-t border-app-hairline pt-3 first:border-t-0 first:pt-0">
      <h3 className="text-control font-semibold text-app-ink">
        <span className="tabular-nums text-app-muted">{n}.</span> {title}
      </h3>
      {children}
    </li>
  );
}
