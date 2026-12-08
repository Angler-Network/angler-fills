import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  // The image copies fixtures/ itself, so the trace must not copy it a second time.
  outputFileTracingExcludes: { "*": ["./fixtures/**"] },
};

export default nextConfig;
