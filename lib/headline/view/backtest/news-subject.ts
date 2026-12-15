import type { BacktestResponse } from "@/lib/headline/schema/api";

/** How the page words the link between a token and its news: a coin by its name, a tokenized stock by its company's equity tag. */
export type NewsSubject = {
  /** What the items must name or carry, after "name" / "tagged": "name Jupiter", "carry the equity tag NVDA". */
  named: string;
  /** What the news is about in a sentence: "JUP", "Nvidia". */
  about: string;
  /** What Angler was asked for: "the ticker JUP", "the text Nvidia". */
  asked: string;
};

export function newsSubject(token: Pick<BacktestResponse["token"], "symbol" | "coinName" | "stock">): NewsSubject {
  if (token.stock) {
    const { ticker, company } = token.stock;
    return { named: `carry the equity tag ${ticker}`, about: company, asked: `the text ${company}` };
  }
  return { named: `name ${token.coinName ?? token.symbol}`, about: token.symbol, asked: `the ticker ${token.symbol}` };
}
