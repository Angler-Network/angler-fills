import type { ReactNode } from "react";

const TONES = {
  muted: "text-app-muted",
  error: "text-app-danger",
} as const;

const SIZES = {
  body: "text-control",
  caption: "text-caption",
} as const;

type NoticeProps = {
  tone?: keyof typeof TONES;
  size?: keyof typeof SIZES;
  /** In a card of its own, for a message that stands alone on a page or under a heading. */
  boxed?: boolean;
  /** Whether a screen reader is told when the line appears: `status` for a muted line, `alert` for an error. */
  announce?: boolean;
  children: ReactNode;
};

/** One line for a loading, empty or failed panel. */
export function Notice({ tone = "muted", size = "body", boxed = false, announce = true, children }: NoticeProps) {
  const role = announce ? (tone === "error" ? "alert" : "status") : undefined;
  return (
    <p
      role={role}
      className={`${boxed ? "rounded-card border border-app-hairline bg-app-card shadow-card p-4 " : ""}${SIZES[size]} ${TONES[tone]}`}
    >
      {children}
    </p>
  );
}
