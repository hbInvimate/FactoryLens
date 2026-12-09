import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // PGlite (tests and demos only, FL_STORAGE=memory) loads its own WebAssembly files at run time.
  serverExternalPackages: ["@electric-sql/pglite"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // The old scripted demo lived here.
    return [{ source: "/monitor", destination: "/", permanent: false }];
  },
  async rewrites() {
    // Clean links for the standalone demo pages in /public.
    return [
      { source: "/laptop-repair", destination: "/laptop-repair/index.html" },
      { source: "/maintenance-demo-2", destination: "/maintenance-demo-2.html" },
    ];
  },
};

export default nextConfig;
