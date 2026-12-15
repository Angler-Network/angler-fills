import { fromBaseUnits, toBaseUnits } from "@/lib/shared/base-units";
import { formatTokenAmount } from "@/lib/shared/format";
import { parseDecimal, toDecimalString } from "@/lib/shared/money";
import { amountOfUnits, multiplierAt } from "@/lib/solana/scaled-ui/scaled-ui";
import type { SwapToken } from "@/lib/solana/tokens";

/** The wallet's holding of the token the card sells, and what the card must keep back from it. */
export type Holding = {
  token: SwapToken;
  /** Integer base units the wallet holds. */
  units: string;
  /** SOL is the one token that pays the network fee and the rent of the new token account, so a reserve stays in the wallet. */
  isNative: boolean;
  reserveLamports: number;
  /** Unix seconds: a scaled token shows the multiplier in force then. */
  seconds: number;
};

/** The most the card lets the wallet sell, in base units. */
function spendableUnits({ units, isNative, reserveLamports }: Holding): bigint {
  const held = BigInt(units);
  const kept = isNative ? BigInt(reserveLamports) : 0n;
  return held > kept ? held - kept : 0n;
}

function uiText(units: string, { token, seconds }: Pick<Holding, "token" | "seconds">): string {
  return amountOfUnits(units, token.decimals, token.scaledUi, seconds).ui;
}

/** The balance as the wallet shows it, in the figures the card prints. */
export function balanceText(holding: Holding): string {
  return formatTokenAmount(uiText(holding.units, holding));
}

/** What Max puts in the amount field: the spendable units as the wallet shows them, exact. */
export function maxAmountText(holding: Holding): string {
  return uiText(spendableUnits(holding).toString(), holding);
}

/** The amount typed in the wallet's unit to base units. A scaled token's raw amount is the typed one over its multiplier. */
export function typedAmountUnits(text: string, token: SwapToken, seconds: number): string | null {
  const multiplier = multiplierAt(token.scaledUi, seconds);
  if (multiplier === "1") return toBaseUnits(text, token.decimals);
  try {
    return toBaseUnits(toDecimalString(parseDecimal(text).div(multiplier)), token.decimals);
  } catch {
    return null;
  }
}

/** The reason the amount cannot be sold from this wallet, as the text of the disabled button, or null when it can. */
export function shortfallText(holding: Holding, amountUnits: string | null): string | null {
  if (amountUnits === null) return null;
  const amount = BigInt(amountUnits);
  if (amount > BigInt(holding.units)) return `Not enough ${holding.token.symbol} (balance ${balanceText(holding)})`;
  if (amount > spendableUnits(holding)) {
    const reserve = formatTokenAmount(fromBaseUnits(String(holding.reserveLamports), holding.token.decimals));
    return `Keep ${reserve} ${holding.token.symbol} for fees (balance ${balanceText(holding)})`;
  }
  return null;
}
