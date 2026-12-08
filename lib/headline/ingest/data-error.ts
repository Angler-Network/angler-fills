export type HeadlineDataErrorKind = "no_pool" | "no_liquidity";

/** The token has no data to run a backtest on. The message is fixed text for the page. */
export class HeadlineDataError extends Error {
  readonly kind: HeadlineDataErrorKind;

  constructor(kind: HeadlineDataErrorKind, message: string) {
    super(message);
    this.name = "HeadlineDataError";
    this.kind = kind;
  }
}
