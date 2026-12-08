/**
 * The Sora file the chart engine loads in its worker, which has its own font set. `app/globals.css` names the same
 * file in its `@font-face` rule: CSS cannot import this constant, so a renamed file needs both changed.
 */
export const SORA_FONT_URL = "/fonts/sora-latin.3dc379dc.woff2";
