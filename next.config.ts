import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Stops `next dev` from rewriting AGENTS.md.
  agentRules: false,
};

export default nextConfig;
