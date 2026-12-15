"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

type CopyLinkButtonProps = {
  /** The path of the link, from the site's root. Null: there is no rule to link to yet. */
  path: string | null;
};

const SAID_MS = 2000;

/** Copies the full address of the rule that was run: opened, it shows the same rule and the same result. */
export function CopyLinkButton({ path }: CopyLinkButtonProps) {
  const [said, setSaid] = useState<"copied" | "failed" | null>(null);
  const copy = async () => {
    if (path === null) return;
    const done = await navigator.clipboard
      .writeText(new URL(path, window.location.origin).toString())
      .then(() => "copied" as const)
      .catch(() => "failed" as const);
    setSaid(done);
    window.setTimeout(() => setSaid(null), SAID_MS);
  };
  return (
    <>
      <Button type="button" variant="secondary" disabled={path === null} onClick={() => void copy()}>
        Copy link
      </Button>
      <span role="status" className="text-caption text-app-muted">
        {said === "copied" && "Link copied: it opens this rule and runs it."}
        {said === "failed" && "The browser did not allow the copy. Copy the address bar instead."}
      </span>
    </>
  );
}
