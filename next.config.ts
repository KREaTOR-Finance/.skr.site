import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  // The Ecosystem/Metrics area was removed: old links land on the home page instead of a 404.
  async redirects() {
    return [
      { source: "/ecosystem", destination: "/", permanent: false },
      { source: "/ecosystem/:path*", destination: "/", permanent: false },
      { source: "/metrics", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
