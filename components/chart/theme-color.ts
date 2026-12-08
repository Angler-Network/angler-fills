/** A theme token (`--app-up`) as a CSS color for the chart canvas, which cannot read Tailwind classes. */
export function themeColor(token: string, alpha = 1): string {
  const channels = getComputedStyle(document.documentElement).getPropertyValue(token).trim().split(/\s+/).join(", ");
  return alpha === 1 ? `rgb(${channels})` : `rgba(${channels}, ${alpha})`;
}
