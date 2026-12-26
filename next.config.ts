import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

const config: NextConfig = {
  devIndicators: false,
  // The demo reset re-runs the seed from the API route; its data files are
  // read from disk at runtime and must be traced into the serverless bundle.
  outputFileTracingIncludes: {
    "/api/panel/admin/reset-demo": ["prisma/seed-data.json", "seed-assets/**"],
  },
  turbopack: {
    root: process.cwd(),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } },
  },
};

export default withNextIntl(config);
