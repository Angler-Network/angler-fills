import { toBacktestFailure, type BacktestFailure } from "./backtest-failure";

const HTTP_INTERNAL_SERVER_ERROR = 500;
const HTTP_CONFLICT = 409;

/** The failures of the backtest, with a text that fits an armed rule: the same statuses and fixed texts. */
export function toArmFailure(error: unknown): BacktestFailure {
  const failure = toBacktestFailure(error);
  return failure.status === HTTP_INTERNAL_SERVER_ERROR
    ? { status: failure.status, kind: "arm_failed", body: { error: "The news could not be read." } }
    : failure;
}

/** A route that does not exist in this mode: polling is live only and the replay is for demo mode. */
export function wrongMode(error: string): BacktestFailure {
  return { status: HTTP_CONFLICT, kind: "wrong_mode", body: { error } };
}
