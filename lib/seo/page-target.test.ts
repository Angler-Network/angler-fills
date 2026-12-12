import { describe, expect, it } from "vitest";
import { canonicalPath, ogImagePath, pageTargetSchema, type PageTarget } from "./page-target";

const WALLET = "FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS";
const MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

describe("page targets", () => {
  it.each<[PageTarget, string, string]>([
    [{ page: "landing" }, "/", "/og?page=landing"],
    [{ page: "headline" }, "/headline", "/og?page=headline"],
    [{ page: "report-entry" }, "/report", "/og?page=report-entry"],
    [{ page: "swap", token: null }, "/swap", "/og?page=swap"],
    [{ page: "swap", token: MINT }, `/swap?token=${MINT}`, `/og?page=swap&token=${MINT}`],
    [{ page: "report", wallet: WALLET }, `/report/${WALLET}`, `/og?page=report&wallet=${WALLET}`],
  ])("%j has the canonical path %s and the preview %s, which the preview route reads back", (target, canonical, og) => {
    expect(canonicalPath(target)).toBe(canonical);
    expect(ogImagePath(target)).toBe(og);
    const query = Object.fromEntries(new URL(og, "http://x").searchParams);
    expect(pageTargetSchema.parse(query)).toMatchObject({ page: target.page });
  });

  it.each([
    { page: "report" },
    { page: "report", wallet: "nope" },
    { page: "swap", token: "nope" },
    { page: "admin" },
    {},
  ])("refuses the preview query %j, so the route prints nothing it was not built to", (query) => {
    expect(pageTargetSchema.safeParse(query).success).toBe(false);
  });
});
