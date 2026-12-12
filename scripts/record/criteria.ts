// How the recorder picks its data. These are selection rules applied to live Coingecko data, not data lists.

export const TOP_POOL_COUNT = 10;
/** Order of the network pools the recorder ranks. */
export const POOL_RANK_SORT = "h24_volume_usd_desc";
/** Pools below this liquidity are skipped: their candles are too sparse for a demo. */
export const MIN_POOL_LIQUIDITY_USD = 100_000;
/** The network's trending pools are where long-tail swaps happen; the top pools by volume are blue chips. */
export const TRENDING_POOL_DURATION = "24h";
export const TRENDING_POOL_COUNT = 10;
/** Trending pools below this liquidity are skipped: their candles are too sparse to price a swap. */
export const MIN_LONG_TAIL_POOL_LIQUIDITY_USD = 25_000;
/** A swap in a pool below this liquidity, in a token that is not a quote asset, is a long-tail swap. */
export const LONG_TAIL_POOL_LIQUIDITY_USD = 1_000_000;
/** A demo wallet fit is preferred when it has at least this many long-tail swaps. */
export const MIN_LONG_TAIL_SWAPS = 1;
export const POOL_TRADES_PERIOD = "7d";
export const POOL_TRADES_PER_PAGE = 300;
/** Skips dust trades when looking for wallets in pool trades. */
export const POOL_TRADES_MIN_VOLUME_USD = 50;

export const MAX_WALLET_CANDIDATES = 30;
/** A wallet with more trades than this many pages is a bot, not a demo user. */
export const WALLET_MAX_PAGES = 3;
export const MIN_SWAPS = 8;
export const MAX_SWAPS = 40;
export const MIN_TOKENS = 2;
export const MIN_DEXES = 2;

/** Example wallets of the report page. The memecoin seller is the demo wallet; the other two are picked by these rules. */
export const MAJORS_MIN_SWAPS = 10;
export const MAJORS_MAX_SWAPS = 60;
/** A swing trader holds for days: its swaps fall on at least this many UTC days. */
export const MAJORS_MIN_DAYS = 3;
/** A swap in a pool with at least this liquidity is a swap of a major. */
export const MAJORS_POOL_LIQUIDITY_USD = 1_000_000;
/** The share of the wallet's swaps that must be swaps of majors, 0.8 for 80%. */
export const MAJORS_MIN_SHARE = "0.8";
/** A swing trader is seen in the sampled pools at least this often, and a wallet seen more than MAJORS_MAX_SAMPLED times is a bot in these pools. */
export const MAJORS_MIN_SAMPLED = 2;
export const MAJORS_MAX_SAMPLED = 12;
/**
 * An example card shows what the report can do only when most of its swaps have a market price: a wallet whose report
 * prices less than this share of its swaps (0.9 for 90%) is left out, and the recorder says so.
 */
export const EXAMPLE_MIN_PRICED_SHARE = "0.9";
/** The pages of a wallet read when looking for a high-frequency one: more than the report reads of it. */
export const BOT_MAX_PAGES = 4;

export const SPOT_TOKEN_COUNT = 5;
export const SPOT_POOLS_PER_TOKEN = 3;

/** The recorder reads the news of each demo token over the last WALLET_WINDOW_DAYS days. */
export const NEWS_REQUEST_INTERVAL_MS = 500;

export const REQUEST_INTERVAL_MS = 150;
/** The keyless GeckoTerminal API allows about 30 calls a minute. */
export const PUBLIC_REQUEST_INTERVAL_MS = 2500;
export const RATE_LIMIT_RETRIES = 3;
export const RATE_LIMIT_WAIT_MS = 10_000;
