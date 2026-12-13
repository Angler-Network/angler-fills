import { SearchX } from "lucide-react";
import Link from "next/link";
import { StateFrame } from "@/components/ui/state-frame";

/** Any page that is not here: the state frame, and the way back. */
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-16">
      <StateFrame
        icon={SearchX}
        title="Not found"
        heading="h1"
        action={
          <Link
            href="/"
            className="accent-focus inline-flex h-10 items-center rounded-control bg-app-accent px-4 text-control font-semibold text-app-on-accent transition-colors hover:bg-app-accent/85"
          >
            Back to the start
          </Link>
        }
      >
        This page does not exist, or the link is wrong.
      </StateFrame>
    </div>
  );
}
