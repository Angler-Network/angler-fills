import { isAddress } from "@solana/kit";
import { z } from "zod";

/** The pages that have a title, a description and a preview image of their own. */
export type PageTarget =
  | { page: "landing" }
  | { page: "headline" }
  | { page: "swap"; token: string | null }
  | { page: "report-entry" }
  | { page: "report"; wallet: string };

const address = z.string().refine((value): boolean => isAddress(value), "must be a Solana address");

/** The query of the preview image: it names a page and its subject, never the text, so the route cannot print what it is told to. */
export const pageTargetSchema = z.discriminatedUnion("page", [
  z.object({ page: z.literal("landing") }),
  z.object({ page: z.literal("headline") }),
  z.object({ page: z.literal("swap"), token: address.optional() }),
  z.object({ page: z.literal("report-entry") }),
  z.object({ page: z.literal("report"), wallet: address }),
]);

const OG_PATH = "/og";

export function ogImagePath(target: PageTarget): string {
  const query = new URLSearchParams({ page: target.page });
  if (target.page === "swap" && target.token !== null) query.set("token", target.token);
  if (target.page === "report") query.set("wallet", target.wallet);
  return `${OG_PATH}?${query}`;
}

/** The page's own path: the canonical link. A swap without a valid token is the plain /swap. */
export function canonicalPath(target: PageTarget): string {
  switch (target.page) {
    case "landing":
      return "/";
    case "headline":
      return "/headline";
    case "report-entry":
      return "/report";
    case "report":
      return `/report/${target.wallet}`;
    case "swap":
      return target.token === null ? "/swap" : `/swap?${new URLSearchParams({ token: target.token })}`;
  }
}
