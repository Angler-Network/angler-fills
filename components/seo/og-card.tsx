import type { PageMeta } from "@/lib/seo/page-texts";
import { SITE_NAME, SOURCE_LINE } from "@/lib/seo/page-texts";

// The tokens of app/globals.css (dark theme), as colours: the preview image is drawn outside the page's stylesheet.
const COLORS = {
  background: "rgb(7, 11, 17)",
  card: "rgb(14, 20, 28)",
  hairline: "rgb(28, 38, 51)",
  ink: "rgb(238, 242, 248)",
  muted: "rgb(154, 166, 182)",
  brand: "rgb(110, 168, 255)",
} as const;

const PADDING_PX = 64;
const TITLE_PX = 64;
const FIGURE_PX = 40;
const SMALL_PX = 28;

type OgCardProps = Pick<PageMeta, "heading" | "figure">;

/** The 1200 x 630 link preview: the page's heading and its main figure on the app's background, with the data attribution. */
export function OgCard({ heading, figure }: OgCardProps) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: PADDING_PX,
        background: COLORS.background,
        color: COLORS.ink,
      }}
    >
      <div style={{ display: "flex", fontSize: SMALL_PX, color: COLORS.brand, letterSpacing: 1 }}>{SITE_NAME}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        <div style={{ display: "flex", fontSize: TITLE_PX, lineHeight: 1.15, fontWeight: 700 }}>{heading}</div>
        {figure !== null && (
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              fontSize: FIGURE_PX,
              padding: "16px 28px",
              borderRadius: 16,
              background: COLORS.card,
              border: `2px solid ${COLORS.hairline}`,
              color: COLORS.ink,
            }}
          >
            {figure}
          </div>
        )}
      </div>
      <div style={{ display: "flex", fontSize: SMALL_PX, color: COLORS.muted }}>{SOURCE_LINE}</div>
    </div>
  );
}
