import Link from "next/link";
import { ModeBadge } from "@/components/ui/mode-badge";
import { PageIntro } from "@/components/ui/page-intro";
import type { SeenRead } from "@/lib/shared/async/stale-read";

/** The title of the spot screen, its mode badge and what the app is. Shown over a token and over a link that names none. */
export function SpotIntro({
  demoMode,
  newestRead,
  refreshing,
}: {
  demoMode: boolean;
  newestRead?: SeenRead;
  refreshing?: boolean;
}) {
  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="text-setting-title text-app-ink">Swap</h1>
        <ModeBadge demoMode={demoMode} newestRead={newestRead} refreshing={refreshing} />
      </div>
      <PageIntro>
        Angler Fills shows what a Solana swap really costs. Search a token, see its price and pools, and swap it with
        the expected cost in front of you.{" "}
        <Link href="/headline" className="underline underline-offset-2">
          Headline orders
        </Link>{" "}
        trade on news, and the{" "}
        <Link href="/report" className="underline underline-offset-2">
          report
        </Link>{" "}
        shows how your past swaps went.
      </PageIntro>
    </>
  );
}
