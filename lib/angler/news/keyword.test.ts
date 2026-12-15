import { describe, expect, it } from "vitest";
import { newsWithKeyword } from "./keyword";

const items = [
  { title: "Jupiter lists a new perps market" },
  { title: "Ban on staking", originalTitle: "Jupiter stoppt Staking" },
  { title: "Market wrap" },
];

describe("newsWithKeyword", () => {
  it.each([
    ["no keyword keeps everything", "", 3],
    ["blanks are no keyword", "   ", 3],
    ["any case, in the English title", "PERPS", 1],
    ["the publisher's own title counts too", "stoppt", 1],
    ["a word no headline holds", "airdrop", 0],
  ])("%s", (_name, keyword, count) => {
    expect(newsWithKeyword(items, keyword)).toHaveLength(count);
  });
});
