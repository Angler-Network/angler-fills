/** One minute OHLCV candle in USD. `timestamp` is unix seconds of the minute's start. */
export type MinuteCandle = {
  timestamp: number;
  open: string;
  high: string;
  low: string;
  close: string;
};

export type PricePoint = {
  /** Unix seconds of the candle start. */
  candleTime: number;
  /** Close of that candle: the last price traded in its minute. */
  price: string;
};
