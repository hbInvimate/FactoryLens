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
    return [
      { source: "/monitor", destination: "/", permanent: false },
      // One sign-in page for everyone: the department chooser and the old per-role sign-in pages are gone.
      { source: "/departments", destination: "/signin", permanent: false },
      { source: "/dashboard/signin", destination: "/signin", permanent: false },
      { source: "/supervisor/signin", destination: "/signin", permanent: false },
      { source: "/maintenance/signin", destination: "/signin", permanent: false },
    ];
  },
};

export default nextConfig;
