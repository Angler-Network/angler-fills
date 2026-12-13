# Demo script

A three-minute walk through Angler Fills on the live site, <https://fills.angler.network>. You click, you say one line, and the screen shows figures that name their source and their time. It needs no wallet and no key. Nothing is signed and no money moves.

The click path was walked on the live build on 13 December 2026; the figures of steps 1 and 2 were read again at about 20:30 UTC. The figures below are from that walk. Figures from a live quote, a live price or new news move: read the screen, not this page. Each step says which figures move.

## Before you start

1. Use a screen 1440 pixels wide, a browser zoom of 100%, dark mode, and no other tabs or notifications.
2. Open two tabs.
   - Tab 1: <https://fills.angler.network>.
   - Tab 2: <https://fills.angler.network/report/FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS>. Let it load. A cold report takes up to about 20 seconds, a warm one a few. Do not reload it during the walk.
3. Do not click **Swap**, **Swap anyway** or **Connect wallet**. A swap on mainnet spends real money. The quote and the cost cost nothing.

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

- Do: show tab 1. Do not scroll. Point at the **Featured rule** card.
- Say: "A headline moves the price. The cost of getting in decides what you keep. This is the featured rule on JUP: the median move after a headline is three basis points, and a round trip costs about eleven. So the guard stays out."
- On screen: the header "Headline orders · Swap · My fills", "Data by CoinGecko" and "GitHub"; the title "Trade the headline. Keep the move."; the card "Featured rule", "JUP headlines of importance 20 or more · hold 60 min · $1,000 a trade", the facts first, "33 headlines · median move +0.03% (+3.3 bps) in 60 min" and "Round trip at $1,000 today: 0.18% (18 bps), quoted 20:27 UTC. Historical headline returns, tested against current execution quotes. No trades placed.", then "In-sample, the guard blocks every trade: the median move is inside the cost. Without it, the 33 blocked trades on JUP headlines would have netted −$80.43 after fees (14 of 33 gained).", the same net the backtest page shows, and "Why JUP: no rule the server tests for this page (each offered token at a few importance levels and holding times) beat its cost, so the card shows the default rule of Headline orders.", "n = 33 headlines with a price · 16 Jun to 13 Dec", the chart "Median path after a headline, 0 to 60 min" with its dashed line "round trip 0.18% (18 bps)", and the source chips "CoinGecko" and "News by Angler" with their read times. On the right, "Three ways in": "Backtest a news rule", "Swap with the cost shown first", "Audit a wallet" ("Memecoin seller paid $149.96 on 30 swaps, 0.80% (79.6 bps) in 29 days", with its read time). The price tape runs along the bottom. The dollar figure, the round trip and the median move change with the Jupiter quote and new headlines.

**2. The rule and the backtest (0:12 - 0:30).**

- Do: click **Run this backtest** in the featured card. On `/headline` the backtest runs by itself; do not press **Run backtest**. Point at the rule ("When JUP news scores 20 or more … Buy $1000 of it, hold 60 min, and skip if the cost is above 100 bps (1.00%)"), then scroll a little to **Backtest result**.
- Say: "A headline order is a rule on news. I test it on a hundred and eighty days of Angler headlines and CoinGecko minute candles. The rule is written on Solana before the result comes back, so it cannot be tuned after."
- On screen: the rule fields, the histogram "Headlines of JUP by importance, last 180 days · highest 50" with "Your rule: 33 headlines at importance 20 or more, of 46.", the token chips (SOL, JUP 46, Bonk, WIF, NVDAx, TSLAx, COINx), and the Arm card. Within a second or two: the chip "Rule locked before the result", "Memo confirmed … UTC", "View the memo on Solana"; "Tested on 33 headlines from 16 Jun 2026 to 13 Dec 2026 · CoinGecko minute OHLCV, 29 windows"; under **Totals**, "The guard blocks every trade of this rule." and "Without the check, the 33 blocked trades would have netted −$56.64 (16 of 33 gained). They are in no total."

### The result (0:30 - 1:15)

**3. How far the price moved (0:30 - 0:55).**

- Do: point at **Cost of each swap: live Jupiter quote**. Scroll to **How far the price moved after a headline**. Point at the sentence, the chart and the first row of the table. Then point at the funnel bar under it.
- Say: "The cost is a live Jupiter quote at the trade's size against a one-dollar quote: about eleven basis points there and back. The chart is the median path of the price after a headline, with its quartiles; the dashed line is that cost. The median never reaches it. So the guard blocks every trade of this rule, and the page says so with its sample."
- On screen: "Cost at today's route, quoted … UTC: Buying $1,000 of JUP and selling it straight back costs 0.18% (18 bps) for the round trip, network fees included. Of that, the size moves the price 0.07% (6.9 bps) on the way in and 0.03% (3.4 bps) on the way out, against a 1 USD quote of the same pair; 0.08% (7.7 bps) is the route's pool fees and spread, which a quote of any size pays." Under it, "Price this rule at $100, $1,000 and $5,000" reads twelve quotes and shows the three round trips side by side (for example 0.12%, 0.18% and 0.25%) Then "Headlines of importance 20 or more moved JUP a median of +0.03% (3.3 bps) in 60 minutes (n = 33). Your round trip costs 0.18% (18 bps) at $1,000. The median move is inside the cost." The table row "All, importance 20 or more": +0.04% (4.4 bps) after 5 min, −0.06% (−6.4 bps) after 15 min, +0.03% (3.3 bps) after 60 min. The funnel: "197 headlines from Angler at importance 20 or more · 118 name Jupiter · 33 linked to it", then "0 traded", "0 blocked by cost", "33 blocked: no edge", "0 no price", "0 skipped", "0 not run". The quote figures move by a few bps from one read to the next; the page says so.

**4. One trade (0:55 - 1:15).**

- Do: scroll to **Trades, by the time Angler read the news**. Click the first row (28 Jun 09:36, "Jupiter's Litterbox Trust added 177.5k JUP …"). Point at the timeline, the article and "Angler read it … UTC", the entry and exit candles, and the candle chart under them.
- Say: "Every trade shows its article, the time Angler read it, and the candle it entered on. The app enters at a price that traded after the news, never before it. The timeline shows how far the price had already moved, and here are the candles around it."
- On screen: "Entered 1 min 59 s after Angler received the item; the price had moved −9.43 bps since the publisher's time.", the three moments "Publisher", "Angler received", "Entry price, at the entry candle's close" with their time and price; the article with "Angler read it 28 Jun 2026, 09:36:02 UTC (rounded up to the second)"; "Entry candle (close, USD) $0.218783, opens 28 Jun 2026, 09:37:00 UTC, closes a minute later", "opens 58 s after Angler read it; its close is the entry price", and "Exit candle (close, USD) $0.216599, opens 28 Jun 2026, 10:38:00 UTC"; the chart "Minute candles from 09:07 to 11:08 UTC. The line is the time Angler read the headline." with Entry and Exit marked; on the right the cost inputs: "Gross −$9.98", "Net", the gross less this trade's cost, "Cost at the rule's size, round trip 0.18% (18 bps)", "Live Jupiter quote at $1,000.00 (read … UTC)", and "Cost of this trade, round trip (est., USD, bps)" with its dollar figure, with the line that the exit sells less than $1,000.00, so this trade's cost differs from the cost at the rule's size. The candles are recorded; the cost and the net move with the quote.

### The guard (1:15 - 1:45)

**5. The guard blocks a replayed headline (1:15 - 1:45).**

- Do: scroll back up to the Arm card and read the line "The guard will block every trigger of this rule". Click **Replay a past headline**. Wait about ten seconds. Then click **Try a size that blocks**, wait for the backtest to run again (about five to ten seconds), and click **Replay a past headline** again. Open **The inputs of the decision**.
- Say: "Now the guard. The backtest measured that the price moved less than the round trip costs, so the guard blocks this rule before it asks my wallet: no edge, no trade. This replay is a real Jupiter quote, the real matcher, nothing sent. At a size that is too big for the pool, the cost more than triples and the pool share hits the thin limit too; the inputs show both."
- On screen: "The guard will block every trigger of this rule. No edge. Cost 18 bps is above the median move of 3.3 bps after 60 min (n = 33)." After the replay: "Replay: $1,000 entry", "Replay. Nothing is sent.", the newest headline (11 Dec 2026, 16:08 UTC, importance 25, "Jupiter launched the Adaptive Swap beta …"), then in red "Blocked: no edge. Cost 16.3 bps is above the median move of 3.3 bps after 60 min (n = 33).", "Nothing is signed.", and the timeline "From the headline to the order" with "Sent: not recorded" and "Landed: not recorded". **Try a size that blocks** says "Sets the size to $13,745, 1% of JUP / SOL on Meteora ($1,374,494 today), the share the guard calls thin". After the second replay: "Replay: $13,777 entry", "Blocked: no edge. Cost 49.3 bps is above the median move of 3.3 bps after 60 min (n = 33).", and under the inputs "The trade is 1% of the liquidity of JUP / SOL on Meteora, at or above the thin-liquidity share of 1%." and "Estimated cost against the limit 0.49% (49.3 bps) / 1.00% (100 bps)". The replay reads its own quote, so its cost differs from the backtest's and moves with each quote (16 to 19 bps at $1,000, 49 to 62 bps at the larger size; the size of the second replay can differ by a few dollars from the button's, because the price is read again); the size and the pool's liquidity move with the price.

### The swap card (1:45 - 2:15)

**6. The cost of a swap, before you sign (1:45 - 2:15).**

- Do: click **Swap** in the header. JUP is already picked and you pay in SOL. In **You pay**, type `1`. Point at the cost strip. Then change the amount to `2000`. Point at the red strip and the red button. Click **Details**.
- Say: "The same cost check sits on the swap card. One SOL costs about a cent and the strip says low. Two thousand SOL is more than a quarter of this pool: the strip turns red, and the button says what the swap will cost. Every row, with its source, is under Details."
- On screen: at 1 SOL, "You receive 284 JUP", "Cost of this swap", the badge **Low cost**, "$0.007151 0.01% (1.2 bps)", "Worst case $0.2945 if the price slips to your limit", and "No fresh news on JUP, the newest is 1d 9h old." At 2,000 SOL: **High cost**, "$1,323.36 1.15% (115.1 bps)", "Worst case $1,891.44 if the price slips to your limit", "Thin pool: this trade is 28% of it. Expect a worse fill, or trade a smaller amount.", and the button "Swap anyway: costs $1,323.36". Under Details: "Jupiter quote · Fresh, 24 seconds left", the chips "Cost known" and "Thin pool", "Expected cost of this trade" with each row, "Trade size against pool liquidity" ("Liquidity today, main pool on Coingecko: JUP / SOL on Orca $410,652"), "Am I late?", and the sources. Every figure moves with the quote and the SOL price.

### What a wallet really paid (2:15 - 3:00)

**7. What a wallet really paid (2:15 - 2:50).**

- Do: switch to tab 2. Point at the verdict, the sentence about the same token in different pools, then **Cost by pool**. Scroll to **Swaps** (sorted by **Cost**). Click the first line (2 Dec 2026, 09:32 UTC, CLAUDIA to SOL, 2 legs) and, in the leg marked **Most expensive swap**, click **Exact values**.
- Say: "This is a real wallet from CoinGecko's data. It paid about a hundred and fifty dollars to slippage and fees. The same token cost it a hundred and eighty basis points on one pool and eighty-six on another. Open any swap: the transaction, what was sold and bought, the fill price, the minute candle it is compared with, and the sum, to the last digit."
- On screen: "This wallet paid $151.05", "0.80% (80.2 bps) of $18,844.69 traded in 29 days · 30 swaps, 30 with a market price", "CLAUDIA 2j5S…W2ZM cost 1.80% (180.4 bps) on meteora (2 swaps) against 0.86% (86.1 bps) on pumpswap (14 swaps).", "The most expensive swap cost $22.18, 2.13% (212.7 bps) of $1,043.19, on meteora at 2 Dec 2026, 09:32 UTC.", the benchmark line ("Benchmark: arrival price, the pool's price in the minute before each swap."), the source chips "CoinGecko" and "Solana", and "Cost by pool". The opened leg: 3HSj…VxUu, 65,231.1 CLAUDIA for 14.0569 SOL, "4,640.5 CLAUDIA per SOL", "Market 4,541.81", "$22.18, 2.13% (212.7 bps)", and the exact values. The example card on tab 1 shows the last report the site built, with its read time; when none is cached it shows the recording of 12 December, $149.96 with 2 fees not read, and the report reads those fees and shows $151.05. If a chip "Partial: N of M fees read" shows, say it: the public RPC refused some reads and the page fills them in by itself.

**8. Close (2:50 - 3:00).**

- Do: stay on the report, or scroll up to the verdict.
- Say: "Trade the headline. Keep the move. Every figure shows its source and its time, and you can redo every number from its row. This is Angler Fills."

## If something goes wrong

- **The report is slow or shows "The report could not be loaded".** A cold report reads many CoinGecko pages and one Solana transaction per swap. Load tab 2 before you start and do not reload it. The site limits how often a report is built; when the page counts down ("The page tries again in N s."), wait for it.
- **A "Partial" chip stays.** The free public Solana RPC refused some reads. The page reads the rest in the background; wait a minute. If it stays, leave it on screen and say it.
- **The backtest says "Too many requests. Try again in …".** The backtest allows 20 runs a minute for each visitor. Wait the time it says and press **Run backtest**.
- **The backtest says there is no recorded or no news data.** In live mode this means the news service did not answer. Wait ten seconds and press **Run backtest** again.
- **No quote loads on the swap card.** Jupiter did not answer. Wait ten seconds and type the amount again.
- **The page or the price shows "Stale".** The CoinGecko read is too old. Reload the page.
- **The replay says "Allowed".** The rule has an edge in the data of the day, and the guard decided from the live quote. Press **Try a size that blocks**, or read what the screen says. Do not read this page's sentence.
- **A figure on screen does not match its inputs.** Stop. The report must be right before it is shown.
