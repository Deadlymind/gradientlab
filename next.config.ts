import type { NextConfig } from "next";

/** The whole site is static files: `next build` writes them to `out/`, and any host can serve them. */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
