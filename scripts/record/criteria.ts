// How the recorder picks its data. These are selection rules applied to live Coingecko data, not data lists.

export const TOP_POOL_COUNT = 10;
/** Order of the network pools the recorder ranks. */
export const POOL_RANK_SORT = "h24_volume_usd_desc";
/** Pools below this liquidity are skipped: their candles are too sparse for a demo. */
export const MIN_POOL_LIQUIDITY_USD = 100_000;
export const POOL_TRADES_PERIOD = "7d";
export const POOL_TRADES_PER_PAGE = 300;
/** Skips dust trades when looking for wallets in pool trades. */
export const POOL_TRADES_MIN_VOLUME_USD = 50;

export const MAX_WALLET_CANDIDATES = 30;
/** A wallet with more trades than this many pages is a bot, not a demo user. */
export const WALLET_MAX_PAGES = 3;
export const MIN_SWAPS = 5;
export const MAX_SWAPS = 40;
export const MIN_TOKENS = 2;
export const MIN_DEXES = 2;

export const SPOT_TOKEN_COUNT = 5;
export const SPOT_POOLS_PER_TOKEN = 3;

/** The recorder reads the news of each demo token over the last WALLET_WINDOW_DAYS days. */
export const NEWS_REQUEST_INTERVAL_MS = 500;
/** Pages of 200 items the recorder reads for one coin. A coin with more news than that is cut, and the manifest says from when. */
export const NEWS_MAX_PAGES = 3;

export const REQUEST_INTERVAL_MS = 150;
/** The keyless GeckoTerminal API allows about 30 calls a minute. */
export const PUBLIC_REQUEST_INTERVAL_MS = 2500;
export const RATE_LIMIT_RETRIES = 3;
export const RATE_LIMIT_WAIT_MS = 10_000;
