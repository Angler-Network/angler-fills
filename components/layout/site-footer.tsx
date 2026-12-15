import { connection } from "next/server";
import { getConfig } from "@/lib/config/config";
import { formatInteger } from "@/lib/shared/format";
import { readRepoStars } from "@/lib/github/stars";
import { shownStars } from "@/lib/github/shown-stars";
import { ANGLER_LINKS, PROVIDERS, REPOSITORY_URL } from "@/lib/shared/links";
import { BrandMark } from "./brand-mark";

const LINK_CLASS = "accent-focus inline-flex items-center gap-1.5 rounded-chip hover:text-app-ink";

/**
 * The foot of every page: one slim muted row. "by Angler" with the mark, the repository with its star count, the demo
 * video once `DEMO_VIDEO_URL` is set, and the data attribution.
 */
export async function SiteFooter() {
  // The demo link follows the running server's settings, not the build's.
  await connection();
  const { demoVideoUrl } = getConfig();
  const stars = shownStars(await readRepoStars());
  return (
    <footer
      aria-label="Site"
      className="mx-auto flex w-full max-w-[100rem] flex-wrap items-center gap-x-5 gap-y-2 border-t border-app-hairline px-4 py-4 text-[12px] text-app-muted"
    >
      <a href={ANGLER_LINKS.site} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        <BrandMark size={14} />
        by Angler
      </a>
      <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        Source on GitHub
        {stars !== null && <span className="tabular-nums text-app-faint">{formatInteger(stars)} stars</span>}
      </a>
      {demoVideoUrl !== undefined && (
        <a href={demoVideoUrl} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          Watch the demo
        </a>
      )}
      <a href={PROVIDERS.coingecko.url} target="_blank" rel="noopener noreferrer" className={`${LINK_CLASS} ml-auto`}>
        Data by CoinGecko
      </a>
    </footer>
  );
}
