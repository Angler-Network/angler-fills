import { type ApiFailure, apiFailure } from "@/lib/api/errors/api-error";
import { toBacktestFailure } from "../../ingest/backtest/backtest-failure";

/** The failures of the backtest, with a text that fits an armed rule: the same codes and fixed texts. */
export function toArmFailure(error: unknown): ApiFailure {
  const failure = toBacktestFailure(error);
  return failure.body.error === "internal_error"
    ? apiFailure("internal_error", "The news could not be read.")
    : failure;
}

/** A route that does not exist in this mode: polling is live only and the replay is for demo mode. */
export function wrongMode(message: string): ApiFailure {
  return apiFailure("wrong_mode", message);
}
