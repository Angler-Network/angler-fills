/** Where the report cache lives on `globalThis`, so a test can drop it between runs. */
export const REPORT_CACHE_KEY = Symbol.for("angler-fills.report-cache");
