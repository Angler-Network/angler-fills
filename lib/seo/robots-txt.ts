/**
 * The cloudflare content signals: the pages may be searched and given to an agent as input, and are not training data.
 * https://contentsignals.org
 */
export const CONTENT_SIGNAL = "search=yes, ai-input=yes, ai-train=no";

export function buildRobotsTxt(baseUrl: string): string {
  return [
    "User-agent: *",
    `Content-Signal: ${CONTENT_SIGNAL}`,
    "Allow: /",
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
    "",
  ].join("\n");
}
