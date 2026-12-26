import type { NextConfig } from "next";

/** For hosts that serve the app below the domain root, e.g. BASE_PATH=/tiny-canvas (GitHub Pages). */
const basePath = process.env.BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  images: { unoptimized: true },
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  // With static export a custom distDir is where the exported site goes, instead of out/.
  ...(process.env.OUT_DIR && { distDir: process.env.OUT_DIR }),
};

export default nextConfig;
