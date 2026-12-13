import { connection } from "next/server";
import { getConfig } from "@/lib/config";
import { ANGLER_LINKS, PROVIDERS, REPOSITORY_URL } from "@/lib/links";
import { BrandMark } from "./brand-mark";

type FooterLink = { label: string; href: string };

const LINK_CLASS = "accent-focus rounded-chip text-app-muted transition-colors hover:text-app-ink";

function Column({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <div>
      <p className="mb-2 text-[12px] font-semibold text-app-faint">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {links.map((link) => (
          <li key={link.label}>
            <a href={link.href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The foot of every page, in the anatomy of the Angler site's footer: the mark and the family it belongs to, columns of
 * links, and a bottom row with the data attribution. "Watch the demo" appears only once `DEMO_VIDEO_URL` is set.
 */
export async function SiteFooter() {
  // The demo link follows the running server's settings, not the build's.
  await connection();
  const { demoVideoUrl } = getConfig();
  const project: FooterLink[] = [{ label: "Source on GitHub", href: REPOSITORY_URL }];
  if (demoVideoUrl !== undefined) project.push({ label: "Watch the demo", href: demoVideoUrl });
  return (
    <footer aria-label="Site" className="mx-auto w-full max-w-[100rem] px-4 pt-6 pb-6">
      <div className="flex flex-col gap-6 rounded-card border border-app-hairline bg-app-card px-5 py-6 text-[13px] shadow-card md:flex-row md:justify-between md:px-8">
        <div className="flex flex-col gap-2">
          <a
            href={ANGLER_LINKS.site}
            target="_blank"
            rel="noopener noreferrer"
            className={`${LINK_CLASS} inline-flex items-center gap-2`}
          >
            <BrandMark size={20} />
            <span className="font-semibold text-app-ink">Part of Angler</span>
          </a>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:gap-12">
          <Column
            title="Angler"
            links={[
              { label: "Angler", href: ANGLER_LINKS.site },
              { label: "News by Angler", href: ANGLER_LINKS.news },
            ]}
          />
          <Column
            title="Sister projects"
            links={[
              { label: "Angler Movers", href: ANGLER_LINKS.movers },
              { label: "Angler Fills", href: ANGLER_LINKS.fills },
              { label: "Angler Pocket", href: ANGLER_LINKS.pocket },
            ]}
          />
          <Column title="This project" links={project} />
        </nav>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-app-faint">
        <a href={PROVIDERS.coingecko.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          Data by CoinGecko
        </a>
        <span>Angler Fills reads prices and news; it never holds funds or signs for you.</span>
      </div>
    </footer>
  );
}
