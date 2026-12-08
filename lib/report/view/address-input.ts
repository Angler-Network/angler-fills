import { isAddress } from "@solana/kit";

export type AddressInput =
  /** Nothing was typed. */
  | { kind: "empty" }
  /** A Solana address: its report opens. */
  | { kind: "address"; address: string }
  /** Something else: the field keeps it and says so. */
  | { kind: "invalid"; text: string };

/** What the address field of the report page got: the query value as the form sends it, with the spaces a paste brings. */
export function readAddressInput(value: string | string[] | undefined): AddressInput {
  const text = (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  if (text === "") return { kind: "empty" };
  return isAddress(text) ? { kind: "address", address: text } : { kind: "invalid", text };
}
