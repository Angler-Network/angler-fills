/**
 * The light theme when the system asks for it: set before the first paint, so a light-scheme visitor never sees the dark
 * page flash, and kept in step when the system changes. Every light rule keys on `data-theme="angler-navy"`.
 */
const SCRIPT = `(() => {
  const media = matchMedia("(prefers-color-scheme: light)");
  const apply = () => {
    if (media.matches) document.documentElement.dataset.theme = "angler-navy";
    else delete document.documentElement.dataset.theme;
  };
  apply();
  media.addEventListener("change", apply);
})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
