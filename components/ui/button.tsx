import type { ComponentProps } from "react";

const BASE = "h-10 rounded-cta text-title disabled:cursor-not-allowed disabled:opacity-50";
const VARIANTS = {
  primary: "bg-app-brand text-app-on-brand",
  secondary: "bg-app-chip text-app-ink",
  /** The action the guard warns about: the swap whose cost is HIGH. */
  danger: "bg-app-down text-app-on-brand",
};

type ButtonProps = Omit<ComponentProps<"button">, "className"> & {
  variant: keyof typeof VARIANTS;
  fullWidth?: boolean;
};

/** The call to action button. Smaller controls (wallet, intervals, slippage) have their own styles. */
export function Button({ variant, fullWidth = false, ...props }: ButtonProps) {
  return <button {...props} className={`${BASE} ${VARIANTS[variant]} ${fullWidth ? "w-full" : "px-4"}`} />;
}
