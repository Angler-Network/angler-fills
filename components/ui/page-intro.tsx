import type { ReactNode } from "react";

/** The one sentence under the top of a page that says what the page is for. */
export function PageIntro({ children }: { children: ReactNode }) {
  return <p className="max-w-3xl text-body text-app-muted">{children}</p>;
}
