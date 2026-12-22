import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The worker URL carries a hash of the bundled worker, so a browser can never pair
// this build with a cached worker from another build. `build:worker` must run first.
function readMetricsWorkerVersion(): string {
  const workerPath = join(process.cwd(), "public", "workers", "metricsWorker.js");
  let contents: Buffer;
  try {
    contents = readFileSync(workerPath);
  } catch {
    throw new Error(`Missing ${workerPath}. Run \`npm run build:worker\` before starting Next.js.`);
  }
  return createHash("sha256").update(contents).digest("hex").slice(0, 16);
}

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
    NEXT_PUBLIC_METRICS_WORKER_VERSION: readMetricsWorkerVersion(),
  },
  // Keep `next dev` from writing managed agent instructions into AGENTS.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    agentFeedback: false,
  },
};

export default nextConfig;
