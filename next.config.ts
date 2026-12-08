import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
