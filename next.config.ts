import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Hide the floating dev indicator so it never covers hero/page content during development.
  devIndicators: false,
};

export default nextConfig;
