# Demo script

This script is for the 3-minute demo video. It runs on the live site, <https://fills.angler.network>, in live mode. You click, you say one line, and the screen shows figures that name their source and their time. Nothing is signed and no money moves.

The click path was walked once on the live build with one headless Chromium and a mock wallet. The times in "Measured" are from that walk (9 December 2026, commit 354c1c3). The figures in the "On screen" lines are from the same walk. Figures move with the market: read them from your screen, not from this page.

## Before you record

1. Use a screen 1440 pixels wide and a browser zoom of 100%. Close other tabs and notifications.
2. Open two tabs.
   - Tab 1: <https://fills.angler.network>.
   - Tab 2: <https://fills.angler.network/report/FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS>. Let it load. A cold report took 19 s in the walk, so you load it before you record. Do not reload it while you record.
3. Read the top of tab 2. If it says "The network fees of N swaps are not in the total cost", the free Solana RPC refused some reads. Wait a minute and reload once. The fees already read are kept. If the notice stays, leave it on screen and say it in step 9: it is true, and the page says so.
4. Have a Wallet Standard wallet ready for step 8. You connect it. You never approve a signature.
5. Do not click **Swap**. A swap on mainnet spends real money. The quote and the cost block cost nothing.

## Timeline

| Time        | Step | Part                                 | Where                  |
| ----------- | ---- | ------------------------------------ | ---------------------- |
| 0:00 - 0:10 | 1    | Open the spot screen                 | Tab 1, `/`             |
| 0:10 - 0:20 | 2    | Find a token: chart and pools        | Tab 1, `/`             |
| 0:20 - 0:50 | 3-4  | The swap card: cost and "Am I late?" | Tab 1, `/`             |
| 0:50 - 1:00 | 5    | The rule                             | Tab 1, `/headline`     |
| 1:00 - 1:15 | 6    | Run the backtest                     | Tab 1, `/headline`     |
| 1:15 - 1:30 | 7    | One trade: article, candles, cost    | Tab 1, `/headline`     |
| 1:30 - 1:40 | 8    | Arm the rule                         | Tab 1, `/headline`     |
| 1:40 - 1:55 | 9    | The report: total cost               | Tab 2, `/report/FapK…` |
| 1:55 - 2:10 | 10   | Cost by token                        | Tab 2                  |
| 2:10 - 2:45 | 11   | One row, from its inputs to its cost | Tab 2                  |
| 2:45 - 3:00 | 12   | Close                                | Tab 2                  |

Speak at about 130 words per minute. Each "Say" line fits its time. If a step runs long, say less. Do not speed up.

Measured on live, from the click to the figure on screen: search results 0.8 s, chart and pools 0.8 s, quote and cost block 0.8 s, Headline Orders page 2.3 s, backtest 0.8 s, report 19.4 s (cold; this is why tab 2 is loaded before you record).

## Script

### Spot screen (0:00 - 0:50)

**1. Open the spot screen (0:00 - 0:10).**

- Do: show tab 1. The page shows the **Live** badge next to **Spot**. Do not scroll.
- Say: "This is Angler Fills. It shows what a Solana trade will cost, and what your trades really cost."
- On screen: the badge **Live**, the header links **Spot**, **Headline Orders** and **Execution report**.

**2. Find a token (0:10 - 0:20).**

- Do: click **Search a token or pool**, type `bonk`, click the **Bonk** result.
- Say: "I search Bonk. Here is its chart and its pools, from Coingecko."
- On screen: the chart **Bonk / SOL** with the line "Candles: CoinGecko CG pool OHLCV · read hh:mm:ss UTC". The table **Pools** with price, liquidity and 24h volume, and the line "Pools, price, liquidity and volume: CoinGecko … read hh:mm:ss UTC · liquidity is today's value".

**3. The cost of the trade (0:20 - 0:40).**

- Do: click **You pay**, type `1` (SOL). Wait for the quote. Point at **Expected cost of this trade**: the rows **Total expected cost**, then **Worst case, at the minimum received**. Point at **This trade, as a share of the pool**.
- Say: "I type one SOL. Before I sign, the card shows what it costs: a few cents, in basis points. And how big my trade is against the pool."
- On screen: the **Jupiter quote** block with the badge "Fresh, N seconds left" and the line "Quote: Jupiter swap API /quote · read hh:mm:ss UTC · valid for 30 s". In the walk: total expected cost $0.0090 (1.5 bps), the share of the pool 0.032%. The source line under the rows names the Coingecko pools, the candle times and the base fee of 5000 lamports.

**4. "Am I late?" (0:40 - 0:50).**

- Do: point at **Am I late?** at the bottom of the card. Do not click **Swap**.
- Say: "Am I late shows how old the newest news on this token is. Here it is old, so the move it started is over."
- On screen: the sentence "The newest news on Bonk is … old, past the 60 minutes the gauge measures: the move it started is over." This is the state in the walk. If the news is newer, the card shows its age, the share of the move already done and the number of past items it comes from. Read what the card shows.

### Headline Orders (0:50 - 1:40)

**5. The rule (0:50 - 1:00).**

- Do: click **Headline Orders** in the header. Point at the five fields: **Token**, **Minimum importance**, **Size (USD)**, **Holding time (minutes)**, **Maximum cost (bps)**. Do not change them.
- Say: "A Headline Order is an order whose trigger is news, not a price. Jupiter news, importance 30 or more, one thousand dollars, one hour, cost under 50 bps."
- On screen: the rule with the defaults: token JUP, importance 30, size 1000, holding time 60, maximum cost 50.

**6. Run the backtest (1:00 - 1:15).**

- Do: click **Run backtest**. Point at the two source lines, then at the four tiles under **Totals**, then at **Where the news went**.
- Say: "The backtest runs the rule on past news and Coingecko minute candles. Every news item is counted: taken, blocked, or not run, and why."
- On screen: the lines "Prices, pool and liquidity: CoinGecko … read hh:mm:ss UTC" and "News: Angler … read hh:mm:ss UTC", and the note "The cost is an estimate, not a fill". Tiles **Net PnL**, **Gross PnL**, **Cost**, **Hit rate**. In the walk: 20 news items, 1 taken, 1 with no price, 12 before the first candle, 6 below the importance.

**7. One trade (1:15 - 1:30).**

- Do: scroll to **Trades, by the time Angler read the news**. Point at the **News** cell of the taken row, then at **Entry candle** and **Exit candle**, then click **Exact values** in the last column.
- Say: "One trade. Here is the article. The app enters at the price that traded in the first minute after Angler read the news, not after it was published. Entry, exit and the cost inputs are all on the row."
- On screen: the article title with "Ingested … UTC" and "Published … UTC, importance N"; the entry candle open price, its time and "N min N s after the ingest"; the exit candle; **Entry cost** with the limit and the pool liquidity "today (read hh:mm:ss UTC)"; **Round-trip cost** with the SOL price for the fee. In the walk: the DeFi story ingested 2026-12-06 12:44:41 UTC, entry $0.210165 at 12:48:00 UTC, exit $0.208171 at 13:57:00 UTC.

**8. Arm the rule (1:30 - 1:40).**

- Do: scroll to **Arm this rule**. Click **Connect wallet** in the header, pick your wallet, approve the connection only. Click **Arm**. Point at the badge **Armed**.
- Say: "I arm the rule. While this tab is open it watches new news. A match prepares the swap and asks my wallet to sign. The app never signs by itself. Nothing runs when I close the tab."
- On screen: the badge **Armed**, the line "Armed rule: JUPy…DvCN, news of importance 30 or more, $1,000 per trade, held 60 minutes, cost limit 50.0 bps.", and "Waiting for the first poll…" or the poll count. Click **Disarm** before you leave the page.
- The live page has no replay button: **Replay a recorded headline** exists only in demo mode. See "Replay" below.

### Execution report (1:40 - 3:00)

**9. The total (1:40 - 1:55).**

- Do: switch to tab 2. Point at **Window** and **Trades**, then at the tiles **Total cost** and **Cost**, then at the source lines under them.
- Say: "The report reads this wallet's swaps from the last 29 days. Total cost, a hundred and fifty-one dollars, ninety-three basis points of what it sold."
- On screen: **Window** 2026-11-10 06:40 UTC to 2026-12-09 06:40 UTC, **Trades** "28 read, 28 in the report". In the walk: **Total cost** $151.1685 ("Price cost $145.8403 plus network fee $5.3282"), **Cost** 93.4 bps "Of $16,188.6934 sold at the market price". The lines "Market prices and pool liquidity: CoinGecko … read hh:mm:ss to hh:mm:ss UTC (oldest N s ago)" and "Network fees: Solana RPC getTransaction · read hh:mm:ss UTC". If the notice about fees shows, read it: "The network fees of N swaps are not in the total. The page says which."

**10. Cost by token (1:55 - 2:10).**

- Do: point at **Cost by token**, then briefly at **Cost by venue** and **Cost by day (UTC)**.
- Say: "Cost by token, venue and day. This wallet paid most on one token."
- On screen: bars with dollars, bps and the swap count, and under each block the line "Sums of the swaps with a price; prices: CoinGecko … read hh:mm:ss UTC". In the walk: CLAUDIA $147.4710, 103.6 bps, 25 swaps; USDC $3.6976, 18.9 bps, 3 swaps.

**11. One row (2:10 - 2:45).**

- Do: scroll to **Swaps, most expensive first**. Keep the first row (label **Most expensive swap**) on screen. Work along the row from left to right.
  1. **Transaction**: point at the link (Solscan) and at the pool link (GeckoTerminal).
  2. **Sold** and **Bought**: the amounts.
  3. **Fill price** and the line "Market": the two prices.
  4. **Market price used**: the rule ("Swap minute open" or "Previous minute close"), the candle time and its age.
  5. **Network fee (USD)**: the lamports.
  6. **Cost (USD, bps)**: click **Exact values**.
- Say: "The most expensive swap. Here is the transaction. I sold this, I bought that. The fill price comes from those two amounts only. The market price is a Coingecko minute candle of the same pool, and its time is here. Sold worth minus bought worth plus the fee is the cost. You can redo it with a calculator."
- On screen: sold worth, bought worth and price cost in **Exact values**, each tied to its candle time; the fee in USD; the share of the pool and the badge **Not thin** or **Thin** with "Current pool liquidity … not at the swap's time". Read these figures from the row. Redo the sum before you record: sold worth minus bought worth plus the fee must equal the cost shown. If it does not, stop and open an issue with the transaction signature.

**12. Close (2:45 - 3:00).**

- Do: stay on the row, or scroll up to the totals. Show the "by CoinGecko" link.
- Say: "Every figure shows its source and its time. You can redo every number from its row. This is Angler Fills."

## Replay (optional, demo mode only)

The cost guard of an armed rule is shown with **Replay a recorded headline**. This button exists only in demo mode, because live news cannot be made to arrive on cue. If you want this shot, record it apart and cut it in after step 8 (15 seconds):

1. Run the app without keys (README, "Run it without keys"). The page shows the badge **Demo: recorded**.
2. Open `/headline`, click **Run backtest**, then **Replay a recorded headline**.
3. Point at the badge **Guard allows** or **Guard blocks**, the article with its ingest time, and the guard rows. Say: "A recorded headline matches the rule. The guard checks the cost against my limit. Here it blocks, and says why. Nothing is signed."

The badge, the numbers and the reason depend on the live Jupiter quote at that moment. Read them from the screen.

## If something goes wrong

- **The report is slow or shows an error.** A cold report reads many Coingecko pages and one Solana transaction per swap. Load tab 2 before you record. Do not click through to it during the video. The page allows 2 report loads a minute for each client: after an answer of 429, wait a minute.
- **The notice about network fees stays.** The free public RPC refuses reads when many arrive. Reload after a minute. Leave the notice on screen if it stays, and say it.
- **No quote loads.** Jupiter did not answer. Wait 10 seconds and type the amount again.
- **The price of the token shows "Stale".** The Coingecko read is too old. Reload the page.
- **The gauge says "not enough data" or shows other words.** Read what the card shows. Do not read this script's sentence.
- **The calculator result does not equal the cost.** Stop. The report must be right before the video shows it.
