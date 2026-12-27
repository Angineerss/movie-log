import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/api/recommendations": ["./data/neighbors.bin"] },
};

export default config;
