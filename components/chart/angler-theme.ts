import type { Theme } from "@angler-network/charts";
import { themeColor } from "./theme-color";

const GRID_ALPHA = 0.045;
const SURFACE_ALPHA = 0.94;
const CROSSHAIR_ALPHA = 0.55;
const VOLUME_ALPHA = 0.28;
const CHART_FONT_SIZE_PX = 11;

/** The chart's colors from the page's design tokens, which the canvas cannot read from Tailwind classes. */
export function anglerTheme(): Theme {
  return {
    background: themeColor("--app-card"),
    surface: themeColor("--app-card", SURFACE_ALPHA),
    chip: themeColor("--app-chip"),
    text: themeColor("--app-ink"),
    mutedText: themeColor("--app-muted"),
    faintText: themeColor("--app-faint"),
    grid: themeColor("--app-ink", GRID_ALPHA),
    border: themeColor("--app-hairline"),
    strongBorder: themeColor("--app-hairline-strong"),
    crosshair: themeColor("--app-muted", CROSSHAIR_ALPHA),
    labelBackground: themeColor("--app-hairline-strong"),
    accent: themeColor("--app-accent"),
    upColor: themeColor("--app-up-fill"),
    downColor: themeColor("--app-down-fill"),
    upWick: themeColor("--app-up-fill"),
    downWick: themeColor("--app-down-fill"),
    volumeUp: themeColor("--app-up-fill", VOLUME_ALPHA),
    volumeDown: themeColor("--app-down-fill", VOLUME_ALPHA),
    fontFamily: "Sora, system-ui, sans-serif",
    fontSize: CHART_FONT_SIZE_PX,
  };
}
