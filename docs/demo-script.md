# Demo script

A 2:40 walk through Angler Fills on the live site, <https://fills.angler.network>. Each shot names its exact URL. It needs no wallet and no key. Nothing is signed and no money moves.

The demo video (under 3 minutes) is at <https://youtu.be/NXURGM5yym4>.

Shots 1, 2 and 7 were walked on the live build on 13 December 2026, between 22:40 and 22:55 UTC, shot 6 on 14 December 2026 at 05:20 UTC, and shots 3 to 5 on 14 December 2026 between 11:25 and 11:29 UTC; the figures below are what the screen showed then. Figures that come from a live quote or a live price move with every read: read the screen, not this page. Each shot says which figures move.

## Before you start

1. Use a screen 1440 pixels wide, a browser zoom of 100%, dark mode, and no other tabs or notifications.
2. Open three tabs and let each one finish loading before you record. A replay and a backtest take about 10 to 15 seconds the first time.
   - Tab 1, the replay: <https://fills.angler.network/headline?token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&side=buy&minImportance=20&keyword=&sizeUsd=1000&holdingMinutes=60&maxCostBps=10&replay=newest>. When step 5 shows, scroll so that "5. The guard's decision" is at the top of the window.
   - Tab 2, the backtest: <https://fills.angler.network/headline?token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&side=buy&minImportance=20&keyword=&sizeUsd=1000&holdingMinutes=60&maxCostBps=100>. Scroll so that the line "Tested on 33 headlines" is at the top.
   - Tab 3, the transaction check: <https://fills.angler.network/report/tx>.
3. Read the guard's decision on tab 1 before you record. The cost comes from a live quote, so it can be above or under the 10 bps limit. Shot 1 has one line for each case:
   - **A, above the limit**: the decision starts "Blocked: estimated cost … is above your 0.10% (10 bps) limit". Use line A.
   - **B, under the limit**: the decision starts "Blocked: no edge." The cost is under 10 bps but above the median move. Use line B.
   - If the decision says "Allowed", the cost is under the limit and under the median move. Do not use this replay: say so in the video or record later.
4. Do not click **Arm**, **Swap**, **Swap anyway** or **Connect wallet**. A swap on mainnet spends real money. Quotes, replays and reports cost nothing.

## Timeline

| Time        | Shot | Part                                     | URL                                              |
| ----------- | ---- | ---------------------------------------- | ------------------------------------------------ |
| 0:00 - 0:10 | 1    | A real JUP headline and the guard        | Tab 1, `/headline?…&maxCostBps=10&replay=newest` |
| 0:10 - 0:35 | 2    | The chain behind the decision            | Tab 1, same page                                 |
| 0:35 - 1:00 | 3    | The cost: round trip, impact, pool fees  | Tab 2, `/headline?…&maxCostBps=100`              |
| 1:00 - 1:15 | 4    | The same rule at $100, $1,000 and $5,000 | Tab 2, same page                                 |
| 1:15 - 1:35 | 5    | Five minutes late                        | Tab 2, same page                                 |
| 1:35 - 1:50 | 6    | One publisher out, and how fast it came  | Tab 2, same page                                 |
| 1:50 - 2:25 | 7    | Check one transaction                    | Tab 3, `/report/tx`, then the sample             |
| 2:25 - 2:40 | 8    | Close                                    | Tab 3                                            |

Speak at about 130 words per minute. If a shot runs long, say less. Do not speed up.

## Script

### 1. A real JUP headline and the guard (0:00 - 0:10)

- URL: tab 1, <https://fills.angler.network/headline?token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&side=buy&minImportance=20&keyword=&sizeUsd=1000&holdingMinutes=60&maxCostBps=10&replay=newest>
- Do: start on "5. The guard's decision". Do not scroll yet.
- Say, line A: "A real Jupiter headline, replayed. The rule would buy a thousand dollars of JUP. The guard blocks it: the round trip costs more than the limit."
- Say, line B: "A real Jupiter headline, replayed. The rule would buy a thousand dollars of JUP. The cost is under the limit, but the guard still blocks it: the round trip costs more than the median move after these headlines."
- On screen, case A: "Blocked: estimated cost 0.19% (19.3 bps) is above your 0.10% (10 bps) limit." and "No edge. Cost 19.3 bps is above the median move of 3.3 bps after 60 min (n = 33)." Case B: "Blocked: no edge. Cost … bps is above the median move of 3.3 bps after 60 min (n = 33)." The cost moves with every quote: read the screen.

### 2. The chain behind the decision (0:10 - 0:35)

- URL: tab 1, same page.
- Do: scroll up to "1. The headline", then down through steps 2, 3 and 4, slowly, and stop on "6. The JSON answers".
- Say: "Every step is shown. The headline, and when Angler read it. Why it counts for JUP. The CoinGecko minute candles for the entry and the exit. The Jupiter quote read now. And the raw answers, as JSON."
- On screen: "Published 11 Dec 2026, 16:08 UTC", "Jupiter launched the Adaptive Swap beta for large swaps on Solana…", importance 25; "This headline is one of the 33 linked items"; "Entry: the close of the candle that opens 11 Dec 2026, 16:09:00 UTC, $0.189704", "It opens 51 s after Angler read the news", "Exit … 17:09:00 UTC, $0.189919"; "4. The Jupiter quote, read now" with the time it was asked; two JSON links. The headline and candles are fixed; the quote time moves.

### 3. The cost: round trip, impact, pool fees (0:35 - 1:00)

- URL: tab 2, <https://fills.angler.network/headline?token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&side=buy&minImportance=20&keyword=&sizeUsd=1000&holdingMinutes=60&maxCostBps=100>
- Do: show "Totals", then point at the line that starts "Backtest quote".
- Say: "Over thirty-three JUP headlines, the median move is three basis points. A round trip costs more: buy, then sell straight back, from two live Jupiter quotes. Part is the size moving the price, part is the pool fee that any size pays. So the guard blocks every trade."
- On screen: "The guard blocks every trade of this rule." "No edge. Cost 17.2 bps is above the median move of 3.3 bps after 60 min (n = 33)." "Backtest quote (11:25 UTC) at today's route: Buying $1,000 of JUP and selling it straight back costs 0.17% (17.2 bps) for the round trip, network fees included. Of that, the size moves the price 0.07% (6.6 bps) on the way in and 0.06% (6.5 bps) on the way out, against a 1 USD quote of the same pair; 0.04% (4.1 bps) is the route's pool fees and spread, which a quote of any size pays." The cost and its parts move with the quote. If the cost is ever under the median move, the line says so: read it, do not say "blocks every trade".

### 4. The same rule at $100, $1,000 and $5,000 (1:00 - 1:15)

- URL: tab 2, same page.
- Do: click **Price this rule at $100, $1,000 and $5,000** under the cost line. Wait for the table (a few seconds).
- Say: "The same rule at three sizes, from twelve fresh quotes. This table does not change the backtest. The bigger the trade, the more it costs: size is part of the risk."
- On screen: "Fresh quote (… UTC) · does not change the backtest. The same rule at three sizes", a table with Round trip, Impact in, Impact out and Pool fees and spread. Fresh quote 11:29 UTC: $100 0.04% (4.2 bps), $1,000 0.13% (13 bps), $5,000 0.24% (24 bps); the backtest quote four minutes earlier was 17.2 bps at $1,000. The figures move with the quotes; the order stays. The table is read later than the backtest quote, so its $1,000 row can differ from the cost line above; only the backtest quote prices the trades.

### 5. Five minutes late (1:15 - 1:35)

- URL: tab 2, same page.
- Do: scroll to the card "If the entry had been 5 minutes later". Click **+5 min**, then **First eligible close** again. Another way in: **Test a 5-minute delay** on the home page opens this card directly.
- Say: "Same headlines, same exit. The entry is the first candle close after Angler read the news. Enter five minutes after that, and the median move drops from plus three to minus twenty-three basis points. Gross moves from past candles; nothing traded."
- On screen: "Gross · historical · 0 executed", "33 of 33 blocked by the rule", "JUP: 29 of 33 headlines compared", the large median "+0.03% (3.3 bps)" at the first eligible close and "−0.23% (−23 bps)" at +5 min, "Difference of the medians: −0.26% (−26.3 bps)", "7 of 29 changed sign", "Angler read the news a median 105 s before the first eligible close (longest 278 s, 33 headlines).", "Exit unchanged: the same candle in both. Target hold 60 min: the exit is the close of the first candle that opens at or after the entry candle + 60 min.", "4 headlines left out of both groups: 4 with no candle exactly 5 min after the entry." The candles are in the past: these figures change only when a new JUP headline joins the rule.

### 6. One publisher out, and how fast it came (1:35 - 1:50)

- URL: tab 2, same page.
- Do: scroll to "Remove one publisher" and pick **cryptobriefing.com (12)**. Then scroll to "Received within" and click **60 s**.
- Say: "Drop the biggest source: the median falls to half a basis point. Keep only news received within a minute: fifteen headlines, same median."
- On screen: "Median gross move without cryptobriefing.com +0.01% (0.5 bps)", "21 of 33 headlines left", "Baseline +0.03% (3.3 bps)"; "15 of 33 headlines received within 60 s", "+0.03% (3.3 bps)", the rows 5 min 25 +0.11% (11.3 bps) and 1 h 32 +0.02% (1.9 bps), and the slowest headline "lag 6 h 49 min 26 s". These figures change only when a new JUP headline joins the rule.

### 7. Check one transaction (1:50 - 2:25)

- URL: tab 3, <https://fills.angler.network/report/tx>, then the sample, <https://fills.angler.network/report/tx/4kj4TfMcKqBteijPEth9d17WLMMGW7zEJbXNZppkVADLnnzRXewcCFBAD39Y2B7YRc39rkCYe4QS8eHaT3o3sxr9>
- Do: point at the field, then click **Try a sample**. Wait for the report (a few seconds).
- Say: "Paste any swap signature. This one is a real swap in JUP's main pool: six and a half SOL for about eighteen hundred JUP. What went in and out comes from the transaction itself. Both sides are priced at the CoinGecko minute before the swap. This one cost almost nothing: about a fifth of a basis point, and a base network fee with no priority fee."
- On screen: "Block time 13 Dec 2026, 22:35:43 UTC", "Paid 6.45626 SOL", "Received 1,848.75 JUP"; "Total cost $0.006729", "Cost 0.00% (0.2 bps)", "Price cost $0.006442", "Network fee $0.0002872", "5,000 lamports: base 5,000, priority 0, at SOL $57.43"; the row with the Orca pool C1Mg…W8Wz and both market prices from the 22:34 UTC minute. These figures are fixed: the swap and its minute are in the past.

### 8. Close (2:25 - 2:40)

- URL: tab 3, same page.
- Do: open **Exact values** in the row, then stop.
- Say: "Every figure shows its source and its time, and you can redo each one from the row. Trade the headline, keep the move: Angler Fills."

## If something goes wrong

- **A replay or a backtest is slow.** The first read of a rule takes about 10 to 15 seconds; load the tabs before you record and do not reload them.
- **The backtest or a report says "Too many requests. Try again in …".** The site limits runs for each visitor. Wait the time it says.
- **The replay says "Coingecko gives no USD price for USDC".** Coingecko's token price answer had no USDC price at that minute, so the guard does not size the swap and falls back to the pool model. This was seen on 14 December 2026 at 11:30 UTC. Reload the replay after a few minutes; do not record it with this line.
- **No table appears after "Price this rule at …".** Jupiter did not answer one of the twelve quotes; the error is under the button. Click it again after ten seconds.
- **The transaction report is slow or says it could not be loaded.** It reads the transaction from the public Solana RPC and the prices from CoinGecko. Wait ten seconds and reload once.
- **A figure on screen does not match its inputs.** Stop. The figures must be right before they are shown.
