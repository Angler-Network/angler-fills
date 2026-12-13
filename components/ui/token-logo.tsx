"use client";

import { useState } from "react";

const SIZES = {
  /** A row of a list. */
  row: "size-6 text-[10px]",
  /** The header of a token. */
  header: "size-10 text-control",
} as const;

type TokenLogoProps = {
  symbol: string;
  /** The token's logo from Coingecko. Without it, or when it does not load, the token's initials are drawn. */
  imageUrl: string | undefined;
  size: keyof typeof SIZES;
};

/** A token's logo. It is decoration next to the symbol, so a screen reader skips it. */
export function TokenLogo({ symbol, imageUrl, size }: TokenLogoProps) {
  const [failed, setFailed] = useState<string>();
  const classes = `${SIZES[size]} shrink-0 rounded-full`;
  if (imageUrl === undefined || failed === imageUrl) {
    return (
      <span aria-hidden className={`${classes} grid place-items-center bg-app-chip font-semibold text-app-muted`}>
        {symbol.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    // A logo from Coingecko's image host: the build cannot know the host, so the image is not optimised.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageUrl}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(imageUrl)}
      className={`${classes} bg-app-chip object-cover`}
    />
  );
}
