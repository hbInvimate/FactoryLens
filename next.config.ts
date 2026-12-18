import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Off: no "Insight" bubble on the pages.
    agentFeedback: false,
  },
  cacheComponents: true,
  // No Next.js dev indicator bubble on the pages; compile and runtime errors still show.
  devIndicators: false,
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
      // The pages moved under each role (lib/auth/roles.ts ROLE_HOME). Old links and bookmarks still work; the query
      // string goes along. After the sign-in rules above, so those still win.
      { source: "/tasks", destination: "/quality/technician", permanent: false },
      { source: "/check/:id", destination: "/quality/technician/check/:id", permanent: false },
      { source: "/sessions/:path*", destination: "/quality/technician/sessions/:path*", permanent: false },
      { source: "/supervisor/:path*", destination: "/quality/supervisor/:path*", permanent: false },
      { source: "/dashboard/:path*", destination: "/quality/engineer/:path*", permanent: false },
      { source: "/maintenance", destination: "/maintenance/technician", permanent: false },
      { source: "/maintenance/:page(tpm|past|repair|soon)/:rest*", destination: "/maintenance/technician/:page/:rest*", permanent: false },
    ];
  },
};

export default nextConfig;
