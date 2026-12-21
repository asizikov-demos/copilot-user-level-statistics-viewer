import type { NextConfig } from "next";

const basePath = process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_BASE_PATH !== '/'
  ? '/copilot-user-level-statistics-viewer'
  : '';

const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: {
    unoptimized: true
  },
  basePath,
  assetPrefix: basePath,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
  // Keep `next dev` from writing managed agent instructions into AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    agentFeedback: false,
  },
};

export default nextConfig;
