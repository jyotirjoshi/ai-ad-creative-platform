import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // Cloudflare R2 public buckets
      { protocol: "https", hostname: "*.r2.dev" },
      // AWS S3
      { protocol: "https", hostname: "*.s3.amazonaws.com" },
      { protocol: "https", hostname: "*.s3.*.amazonaws.com" },
      // Any user-configured CDN
      ...(process.env.STORAGE_PUBLIC_URL
        ? [{ protocol: "https" as const, hostname: new URL(process.env.STORAGE_PUBLIC_URL).hostname }]
        : []),
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  // Suppress sharp warning on Vercel (not available in Edge runtime)
  serverExternalPackages: ["sharp", "rembg-node"],
};

export default nextConfig;
