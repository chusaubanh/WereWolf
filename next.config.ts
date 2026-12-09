import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  // Dev only: lets http://127.0.0.1 load /_next dev assets (otherwise the page never hydrates).
  allowedDevOrigins: ["127.0.0.1"],
  // Thumbnails use quality 50, key visuals 60; 320 fits a two-column mobile card at 2x better than 384.
  images: { qualities: [50, 60, 75], imageSizes: [32, 48, 64, 96, 128, 256, 320] },
};
export default nextConfig;
