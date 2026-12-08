import type { ReactNode } from "react";

type QueryNoteProps = {
  tone?: "muted" | "error";
  children: ReactNode;
};

/** One line for a loading, empty or failed panel. */
export function QueryNote({ tone = "muted", children }: QueryNoteProps) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`text-body ${tone === "error" ? "text-app-down" : "text-app-muted"}`}
    >
      {children}
    </p>
  );
}
