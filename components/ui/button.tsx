import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const BASE =
  "rounded-control text-control font-semibold transition-colors duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
const VARIANTS = {
  /** The one primary action of a view. */
  primary: "bg-app-accent text-app-on-accent hover:bg-app-accent/85",
  secondary: "border border-app-hairline-strong bg-app-chip text-app-ink hover:bg-app-selected",
  /** The action the guard warns about: the swap whose cost is HIGH. Outlined: a filled red is only a confirm step. */
  danger: "border border-app-danger text-app-danger hover:bg-app-danger/10",
};

type ButtonProps = Omit<ComponentProps<"button">, "className"> & {
  variant: keyof typeof VARIANTS;
  fullWidth?: boolean;
};

/** The call to action button. Smaller controls (wallet, intervals, slippage) have their own styles. */
export function Button({ variant, fullWidth = false, ...props }: ButtonProps) {
  return <button {...props} className={`h-10 ${BASE} ${VARIANTS[variant]} ${fullWidth ? "w-full" : "px-4"}`} />;
}

type ButtonLinkProps = { variant: keyof typeof VARIANTS; href: string; children: ReactNode };

/** The call to action as a link: the same look as the button, for a move to another screen. */
export function ButtonLink({ variant, href, children }: ButtonLinkProps) {
  return (
    <Link
      href={href}
      className={`${BASE} ${VARIANTS[variant]} inline-flex min-h-10 items-center justify-center px-4 py-2 text-center`}
    >
      {children}
    </Link>
  );
}
