import path from "node:path";

import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Fail the production build on type errors — this app is TypeScript-strict by contract.
  typescript: { ignoreBuildErrors: false },
  // Pin the workspace root so a stray lockfile in a parent directory can't
  // change what gets traced into the deployment bundle.
  outputFileTracingRoot: path.join(import.meta.dirname, "."),
};

// Points next-intl at src/i18n/request.ts. No routing config is passed on
// purpose — the locale lives in a cookie and URLs are never rewritten.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
