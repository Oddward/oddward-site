import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prerendered to ./out and served by Cloudflare static assets; /api/* lives in worker/.
  output: "export",
  experimental: {
    optimizePackageImports: ["@chakra-ui/react"],
  },
  reactStrictMode: true,
};

export default nextConfig;
