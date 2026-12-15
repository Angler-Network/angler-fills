/** The rate limit settings of a test environment. Every value matches `.env.example`. */
export const rateLimitEnv = {
  RATE_LIMIT_WINDOW_SECONDS: "60",
  RATE_LIMIT_MAX_CLIENTS: "10000",
  RATE_LIMIT_CLIENT_IP_HEADER: "",
  RATE_LIMIT_REPORT: "10",
  RATE_LIMIT_SWAP: "30",
  RATE_LIMIT_BACKTEST: "6",
  RATE_LIMIT_GAUGE: "10",
  RATE_LIMIT_ARM: "12",
  RATE_LIMIT_GUARD: "6",
  RATE_LIMIT_SPOT: "60",
  RATE_LIMIT_PRETRADE: "30",
};
