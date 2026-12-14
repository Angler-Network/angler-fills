# Screenshots

All three are from the live build (<https://fills.angler.network>), 14 December 2026, 08:12 to 08:14 UTC, with real CoinGecko reads and Jupiter quotes. Quotes move from one read to the next, so the round trip in each image is the one quoted on that page (for example 20.1 bps on the backtest, quoted 08:00 UTC). Each figure has its source chip and read time. The animation and the landing page are at the top of the [README](../README.md).

Headline Orders backtest of the default rule on JUP: the sample and its window, the guard's verdict with what the blocked trades would have netted, the round trip from live Jupiter quotes split into each swap's size cost and the route's pool fees and spread, and the move after a headline against that round trip:

![Headline Orders backtest: the totals with the guard's verdict, the cost of each swap from Jupiter quotes, and how far the price moved after a headline](screenshots/headline-backtest.png)

Swap card with 2,000 SOL for JUP: the cost strip is red, the pool is thin, and the button says what the swap costs:

![Swap card with a high cost: red cost strip, thin pool, and the button that names the cost](screenshots/swap-cost-strip.png)

My fills, the example wallet "Memecoin seller": the verdict, the cost by pool and the benchmark:

![My fills: the verdict and the cost by pool](screenshots/report.png)
