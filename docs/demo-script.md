# Demo script

A three-minute walk through Angler Fills on the live site, <https://fills.angler.network>. You click, you say one line, and the screen shows figures that name their source and their time. It needs no wallet and no key. Nothing is signed and no money moves.

The click path was walked on the live build on 12 December 2026. The figures below are from that walk. They move with the market and the news: read the screen, not this page.

## Before you start

1. Use a screen 1440 pixels wide, a browser zoom of 100%, and no other tabs or notifications.
2. Open two tabs.
   - Tab 1: <https://fills.angler.network>.
   - Tab 2: <https://fills.angler.network/report/FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS>. Let it load. A cold report takes about 20 seconds. Do not reload it during the walk.
3. Do not click **Swap**. A swap on mainnet spends real money. The quote and the cost cost nothing.

## Timeline

| Time        | Step | Part                                  | Where                  |
| ----------- | ---- | ------------------------------------- | ---------------------- |
| 0:00 - 0:12 | 1    | The finding                           | Tab 1, `/`             |
| 0:12 - 0:30 | 2    | The rule and the backtest             | `/headline`            |
| 0:30 - 0:55 | 3    | How far the price moved, against cost | `/headline`            |
| 0:55 - 1:15 | 4    | One trade: article, candles, cost     | `/headline`            |
| 1:15 - 1:45 | 5    | The guard blocks a replayed headline  | `/headline`            |
| 1:45 - 2:15 | 6    | The cost of a swap, before you sign   | `/swap`                |
| 2:15 - 2:50 | 7    | What a wallet really paid             | Tab 2, `/report/FapK…` |
| 2:50 - 3:00 | 8    | Close                                 | Tab 2                  |

Speak at about 130 words per minute. If a step runs long, say less. Do not speed up.

## Script

### The finding (0:00 - 0:30)

**1. The finding (0:00 - 0:12).**

- Do: show tab 1. Do not scroll.
- Say: "A headline moves the price. The cost of getting in decides what you keep. This is the finding on JUP: the median move after a headline is two basis points, and a round trip costs ninety-six."
- On screen: "Median move after a JUP headline", the large median move (+0.02%, 1.9 bps in 60 min), "Round trip at $1,000: 0.96% (96.4 bps)", the sentence "The median move is inside the cost", "n = 36 headlines with a price", and the source chips "CoinGecko" and "News by Angler" with their read times.

**2. The rule and the backtest (0:12 - 0:30).**

- Do: click **Run this backtest**. On `/headline`, point at the rule sentence ("When JUP news scores 20 or more, buy $1,000, hold 60 min, skip if the cost is above 100 bps"). Click **Run backtest**.
- Say: "A Headline Order is a rule on news. I test it on a hundred and eighty days of real headlines and CoinGecko minute candles."
- On screen: the sentence, the importance histogram, the chips of tokens with headlines. Within five seconds: "Tested on 36 headlines from 15 Jun 2026 to 12 Dec 2026 · CoinGecko minute OHLCV, 32 windows", then three totals, each with its n: Net PnL (n = 36), Hit rate (n = 36), Average round trip (n = 36).

### The result (0:30 - 1:15)

**3. How far the price moved (0:30 - 0:55).**

- Do: scroll to **How far the price moved after a headline**. Point at the sentence, the chart and the first row of the table. Then point at the funnel bar.
- Say: "The chart shows the median path of the price after a headline, with its quartiles. The dashed line is what the round trip costs. The price never leaves the cost. So this rule loses, and the page says so with its sample."
- On screen: "Headlines of importance 20 or more moved JUP a median of +0.02% (1.9 bps) in 60 minutes (n = 36). Your round trip costs 0.96% (96.4 bps) at $1,000. The median move is inside the cost." The funnel: "197 headlines from Angler at importance 20 or more · 170 name Jupiter · 36 linked to it", then the counts traded, blocked by cost, no price, skipped, not run.

**4. One trade (0:55 - 1:15).**

- Do: scroll to **Trades, by the time Angler read the news**. Take the first row. Point at the article link, "Angler read it … UTC", the entry candle and the exit candle, and the wait ("N s after Angler read it"). Click **Show the candles**.
- Say: "Every trade shows its article, the time Angler read it, and the candle it entered on. The app enters at a price that traded after the news, never before it. Here are the candles around it."
- On screen: the entry and exit candles with their time and close price, the cost inputs, and the chart with a line where Angler read the headline and the entry and exit marked.

### The guard (1:15 - 1:45)

**5. The guard blocks a replayed headline (1:15 - 1:45).**

- Do: in the Arm card, read the line "The guard will block every trigger of this rule". Click **Replay a past headline**. Wait about eight seconds. Then click **Try a size that blocks**, wait for the backtest to run again (about five seconds) and replay again.
- Say: "Now the guard. The backtest measured that the price moved less than the round trip costs, so the guard blocks this rule before it asks my wallet: no edge, no trade. This replay is a real Jupiter quote, the real matcher, nothing sent. A rule whose median move is above its cost passes the edge check; a size that is too big for the pool is blocked by cost."
- On screen: "Replay: $1,000 entry", "Replay. Nothing is sent.", the article, then in red "Blocked: no edge. Cost 96.2 bps is above the median move of 1.9 bps after 60 min (n = 36).", and "Nothing is signed." After the larger size the cost limit decides first: "Blocked: estimated cost … is above your 1.00% (100 bps) limit. Pool …; your trade is 1% of it."

### The swap card (1:45 - 2:15)

**6. The cost of a swap, before you sign (1:45 - 2:15).**

- Do: click **Swap** in the header. In **You pay**, type `1`. Point at the cost strip. Then change the amount to `2000`. Point at the red strip and the red button. Click **Details**.
- Say: "The same cost check sits on the swap card. One SOL costs a few cents and the strip says low. Two thousand SOL is a large share of this pool, the strip turns red, and the button says what the swap will cost. Every row, with its source, is under Details."
- On screen: "Cost of this swap", the cost in dollars and as a rate, the badge **Low cost** or **High cost**, "Worst case … if the price slips to your limit"; at 2,000 SOL "Thin pool: this trade is 27.9% of it" and the button "Swap anyway: costs $1,457.81". Under Details: the quote, each cost row, the pool liquidity and the sources. The figures move with the quote.

### What a wallet really paid (2:15 - 3:00)

**7. What a wallet really paid (2:15 - 2:50).**

- Do: switch to tab 2. Point at the verdict, the sentence about the same token in different pools, then **Cost by pool**. Click the first swap line (**Most expensive swap**) and then **Exact values**.
- Say: "This is a real wallet from Coingecko's data. It paid one hundred and fifty dollars to slippage and fees. The same token cost it eighty-six basis points on one pool and a hundred and eighty on another. Open any swap: the transaction, what was sold and bought, the fill price, the minute candle it is compared with, and the sum, to the last digit."
- On screen: "This wallet paid $149.96", the basis line (0.80% (79.6 bps) of $18,844.69 traded in 29 days · 30 swaps), "Cost by pool", the benchmark line ("arrival price, the pool's price in the minute before each swap"), the source chips "CoinGecko" and "Solana". If a chip "Partial: N of M fees read" shows, say it: the public RPC refused some reads and the page fills them in by itself.

**8. Close (2:50 - 3:00).**

- Do: stay on the report, or scroll up to the verdict.
- Say: "Trade the headline. Keep the move. Every figure shows its source and its time, and you can redo every number from its row. This is Angler Fills."

## If something goes wrong

- **The report is slow or shows an error.** A cold report reads many CoinGecko pages and one Solana transaction per swap. Load tab 2 before you start and do not reload it. The page allows two report loads a minute for each address.
- **A "Partial" chip stays.** The free public Solana RPC refused some reads. The page reads the rest in the background; wait a minute. If it stays, leave it on screen and say it.
- **The backtest says there is no recorded or no news data.** In live mode this means the news service did not answer. Wait ten seconds and press **Run backtest** again.
- **No quote loads on the swap card.** Jupiter did not answer. Wait ten seconds and type the amount again.
- **The price shows "Stale".** The CoinGecko read is too old. Reload the page.
- **The replay says "Allowed".** The rule has an edge in the data of the day, and the guard decided from the live quote. Press **Try a size that blocks**, or read what the screen says. Do not read this page's sentence.
- **A figure on screen does not match its inputs.** Stop. The report must be right before it is shown.
