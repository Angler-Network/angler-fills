/** The star count worth printing next to "GitHub": none when it is unknown or 0, so the label reads "GitHub" alone. */
export function shownStars(stars: number | null): number | null {
  return stars !== null && stars > 0 ? stars : null;
}
