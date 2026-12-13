import type { NextConfig } from "next";

/**
 * The read API, its OpenAPI document and llms.txt answer any origin, so an agent or a page in a browser can call them.
 * GET only: the routes that build or send a swap, and the MCP endpoint, stay same-origin for a browser.
 */
const READ_ONLY_CORS = [
  { key: "Access-Control-Allow-Origin", value: "*" },
  { key: "Access-Control-Allow-Methods", value: "GET" },
];

export const corsHeaders = async () =>
  ["/api/:path*", "/openapi.json", "/llms.txt"].map((source) => ({ source, headers: READ_ONLY_CORS }));

const nextConfig: NextConfig = {
  headers: corsHeaders,
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  // The image copies fixtures/ itself, so the trace must not copy it a second time.
  outputFileTracingExcludes: { "*": ["./fixtures/**"] },
  // `next dev` would otherwise write agent rules and upgrade notes into the tracked AGENTS.md of every clone.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
