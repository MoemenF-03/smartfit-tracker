import path from "node:path";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Fail the production build on type errors — this app is TypeScript-strict by contract.
  typescript: { ignoreBuildErrors: false },
  // Pin the workspace root so a stray lockfile in a parent directory can't
  // change what gets traced into the deployment bundle.
  outputFileTracingRoot: path.join(import.meta.dirname, "."),
};

export default nextConfig;
