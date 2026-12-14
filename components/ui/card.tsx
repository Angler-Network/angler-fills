import type { ReactNode } from "react";

const GAPS = {
  /** The heading and the content stack as blocks; the heading keeps its own margin. */
  none: "",
  three: "flex flex-col gap-3",
} as const;

type CardProps = {
  gap?: keyof typeof GAPS;
  className?: string;
  /** The fragment a link opens the card on. */
  id?: string;
  /** The visible heading. Without it, the card is named by `titleId` (a heading the caller draws) or by `label`. */
  title?: string;
  children: ReactNode;
} & ({ titleId: string; label?: never } | { label: string; titleId?: never });

/** A titled panel: the one box of the app, with its heading tied to it for a screen reader. */
export function Card({ gap = "three", className, id, title, titleId, label, children }: CardProps) {
  const classes = ["rounded-card border border-app-hairline bg-app-card p-4 shadow-card", GAPS[gap], className]
    .filter(Boolean)
    .join(" ");
  return (
    <section id={id} aria-labelledby={titleId} aria-label={label} className={classes}>
      {title !== undefined && (
        <h2 id={titleId} className={gap === "none" ? "mb-3 text-setting-title" : "text-setting-title"}>
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}
