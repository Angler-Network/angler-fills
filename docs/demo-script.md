# Demo video script

This script is for the 3-minute demo video of the hackathon submission. It tells you what to click and what to say, second by second.

The video shows four things: connect a wallet, the execution report, one expensive swap explained number by number, and the pre-trade cost on the swap card.

## Before you record

This script describes the finished app. It does not run on `main` until these are true:

- The spot screen (#20) and the pre-trade cost (#23) are merged into `main`.
- You have a Coingecko key on the Analyst plan or above, or `fixtures/` holds the recording of a demo wallet (`pnpm fixtures:record`). Until then, the report in demo mode shows "Demo mode has no recorded wallet".

Choose one mode and use it for the whole video:

| Mode                    | Use when                                           | What is different                                                                                                                                    |
| ----------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live (recommended)      | You have a key and a wallet with recent swaps.     | You connect a real wallet. The card shows "Your past cost". You do not click Swap.                                                                   |
| Demo (no key, recorded) | You have no key but `fixtures/` holds a recording. | `/report` opens the demo wallet by itself. Step 2 has no wallet popup. The card shows no "Your past cost". Use only a token that the recorder saved. |

Prepare these items:

1. Use `.env.local` with `COINGECKO_API_KEY` (live mode). For the recording only, set `COINGECKO_CACHE_SECONDS=300`. A report is then kept for 5 minutes and a reload is fast. Set it back after the recording.
2. Use a wallet with at least 5 swaps in the last 29 days, in at least 2 different tokens. One swap must cost clearly more than the others.
3. Run `pnpm build && pnpm start`. Do not record with `pnpm dev`: it is slower.
4. Use a screen of 1440 pixels wide or more, and a browser zoom of 100%. The swap table is 72 rem (1152 pixels) wide.
5. Open the report once before you record, and read it. Choose the swap you will explain. It must be the first row, with the label "Most expensive swap". It must be a priced row with a network fee in USD.
6. Write the figures of that row in the table "Figures to read" below. Copy them from "Exact values". Do not round them. Then redo the sum with a calculator: `[SOLD WORTH] - [BOUGHT WORTH] + [FEE USD]` must equal `[TOTAL COST]`. If it does not, stop. Do not record. Find the cause first.
7. Open a second browser tab on `/?token=[MINT]`. `[MINT]` is the token of the expensive swap that is not SOL, USDC or USDT. Hover over a token in the Sold or Bought column of the row to see its full address. Choose "You pay" in SOL or USDC.
8. Close other tabs, notifications and wallet popups. Do not show a private key, a seed phrase or the `.env.local` file.

Do not click **Swap** in the video. A swap on mainnet spends real money. The quote and the card cost nothing.

## Timeline

| Time        | Part                                 | Where                       |
| ----------- | ------------------------------------ | --------------------------- |
| 0:00 - 0:20 | The product                          | Spot screen `/`             |
| 0:20 - 0:40 | Connect a wallet                     | Header                      |
| 0:40 - 1:10 | The report: totals                   | `/report/[wallet]`          |
| 1:10 - 2:15 | One expensive swap, number by number | First row of the swap table |
| 2:15 - 2:45 | The pre-trade cost                   | Swap card, second tab       |
| 2:45 - 3:00 | Sources and close                    | Bottom of the report        |

Speak at about 130 words per minute. Each part has a word limit under its title. Do not add words. If a part runs long, say less. Do not speed up.

## Script

### 1. The product (0:00 - 0:20, 40 words at most)

**Show:** the spot screen at `/` with the chart and the swap card. Do not scroll.

**Say:**

> This is Angler Fills. It is a Solana spot screen with an execution report. The report shows what your swaps really cost. Every number comes from Coingecko data and from the Solana transaction.

### 2. Connect a wallet (0:20 - 0:40, 35 words at most)

**Do:**

1. Click **Connect wallet** at the top right.
2. Click your wallet in the list. Approve in the wallet popup.
3. Wait until the header shows the short address and **Disconnect**.
4. Click **Execution report** in the header.

In demo mode, skip steps 1 to 3. Click **Execution report**. The page opens the demo wallet by itself.

**Say:**

> I connect my wallet with Wallet Standard. The app never holds my keys. Now I open the execution report.

In demo mode, say instead:

> This is the demo wallet. Its swaps are recorded data.

### 3. The report: totals (0:40 - 1:10, 65 words at most)

**Do:**

1. Wait until the page shows the title **Execution report**. Point at the **Window** and **Trades** lines.
2. Point at the tiles **Total cost** and **Cost**.
3. Move the pointer over the three blocks **Cost by token**, **Cost by venue** and **Cost by day (UTC)**.
4. Point at the tiles **No market price**, **Invalid amount** and **Excluded anomalous**.

**Say:**

> The report reads this wallet's swaps from the last 29 days. The total cost is `[TOTAL COST]` dollars. That is `[COST BPS]` basis points of what I sold. Here is the cost by token, venue and day. These tiles count the swaps that are not in the totals. Nothing is hidden.

### 4. One expensive swap, number by number (1:10 - 2:15, 150 words at most)

**Do:** scroll to **Swaps, most expensive first**. The first row has the label **Most expensive swap**. Keep that row on screen. Work along the row from left to right.

| Time | Do                                                                                              | Say                                                                                                                                      |
| ---- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 1:10 | Point at the **Transaction** cell. Click the link. Show the fee on the explorer. Close the tab. | "This is the most expensive swap. Its transaction is on the explorer. The fee is `[LAMPORTS]` lamports."                                 |
| 1:25 | Point at **Sold** and **Bought**.                                                               | "I sold `[SOLD AMOUNT]` `[SOLD TOKEN]`. I bought `[BOUGHT AMOUNT]` `[BOUGHT TOKEN]`."                                                    |
| 1:32 | Point at **Fill price**, then at the line that starts with "Market".                            | "The fill price is `[FILL PRICE]`. It comes from these two amounts only. At the market price it was `[MARKET RATIO]`."                   |
| 1:42 | Point at **Market price used**. Point at the rule and the candle time.                          | "Each market price is a Coingecko minute candle of the same pool. The rule is `[RULE]`. The candle is `[CANDLE TIME]`, before the swap." |
| 1:55 | Point at **Network fee**.                                                                       | "The fee is `[LAMPORTS]` lamports at the SOL price of that minute. That is `[FEE USD]` dollars."                                         |
| 2:02 | Point at **Cost**. Click **Exact values**.                                                      | "Sold worth `[SOLD WORTH]`. Bought worth `[BOUGHT WORTH]`. The difference is the price cost, `[PRICE COST]`. Add the fee."               |
| 2:10 | Point at the total, then at **Thin liquidity**.                                                 | "The total is `[TOTAL COST]` dollars, `[COST BPS]` basis points. This swap is `[SHARE]` of the pool: `[THIN VERDICT]`."                  |

### 5. The pre-trade cost (2:15 - 2:45, 70 words at most)

**Do:**

1. Switch to the second tab, on `/?token=[MINT]`.
2. Click **You pay** and type `[AMOUNT]`. Wait for the quote.
3. Point at **Expected cost of this trade**: the **Total expected cost** row and the **Worst case, at the minimum received** row.
4. Point at **Trade size against pool liquidity**, then at **This trade, as a share of the pool**.
5. Type a larger amount until the red text **Thin liquidity** appears. Wait for the new quote. If it does not appear at an amount you accept, skip this step and the warning sentence below.
6. In live mode, point at **Your past cost on** the token.
7. Do not click **Swap**.

**Say:**

> Now the cost before I trade. I type an amount. The card shows the expected cost, `[EXPECTED COST]` dollars, and the worst case, `[WORST CASE]`. It uses the same formula as the report. At this size the trade is `[CARD SHARE]` of the pool. The card warns at `[THRESHOLD]` or more. Here is my own past cost on this token: `[OWN BPS]` basis points.

In demo mode, remove the last sentence. If the warning did not appear, remove the sentence that starts with "The card warns".

### 6. Sources and close (2:45 - 3:00, 35 words at most)

**Do:** switch to the report tab. Scroll to the bottom to **Where the numbers come from**. Stop on the Coingecko endpoints and the "by CoinGecko" link. Hold for 3 seconds.

**Say:**

> Each price names its source and its time. You can redo every number from its row. This is Angler Fills.

## Figures to read

Fill this table before you record. Read each figure on screen. Do not invent a figure. Do not round it.

| Placeholder                        | Where to read it                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| `[TOTAL COST]`, `[COST BPS]`       | Tiles **Total cost** and **Cost**                                                     |
| `[LAMPORTS]`                       | **Network fee** cell, line "lamports"                                                 |
| `[SOLD AMOUNT]`, `[BOUGHT AMOUNT]` | **Sold** and **Bought** cells                                                         |
| `[SOLD TOKEN]`, `[BOUGHT TOKEN]`   | Token symbol or short address in those cells                                          |
| `[FILL PRICE]`                     | **Exact values**: "Fill price, sold per bought"                                       |
| `[MARKET RATIO]`                   | **Exact values**: "Market price, sold per bought"                                     |
| `[RULE]`, `[CANDLE TIME]`          | **Market price used**: for example "Previous minute close, candle" and its time       |
| `[FEE USD]`                        | **Exact values**: "Network fee"                                                       |
| `[SOLD WORTH]`, `[BOUGHT WORTH]`   | **Exact values**: "Sold worth" and "Bought worth"                                     |
| `[PRICE COST]`                     | **Exact values**: "Price cost"                                                        |
| `[SHARE]`, `[THIN VERDICT]`        | **Thin liquidity** cell: the share of the pool and "Thin liquidity" or "Not thin"     |
| `[MINT]`                           | Full address of the bought token: hover over it                                       |
| `[AMOUNT]`                         | An amount you choose. The quote must show a share of the pool that you can read       |
| `[EXPECTED COST]`, `[WORST CASE]`  | Swap card: **Total expected cost** and **Worst case, at the minimum received**        |
| `[CARD SHARE]`, `[THRESHOLD]`      | Swap card: **This trade, as a share of the pool**, and the percent in the red warning |
| `[OWN BPS]`                        | Swap card: **Your past cost on** the token                                            |

## If something goes wrong

- **The report is slow.** A report that is not in the cache reads up to 200 swaps. Open it once before you record. With `COINGECKO_CACHE_SECONDS=300` it stays ready for 5 minutes.
- **A row says "No market price".** Coingecko has no candle near that swap. Choose another swap. Do not hide the row: the totals count it.
- **The card shows "unavailable" for the prices.** A price call failed or has no recording. Check the key and the mode, then reload.
- **No quote loads.** Jupiter did not answer. Wait 10 seconds and type the amount again.
- **The calculator result does not equal the total.** Stop. The report must be right before the video shows it. Open an issue with the transaction signature.
