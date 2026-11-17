import type { NextConfig } from "next";

const storageUrl = process.env.STORAGE_PUBLIC_URL;
const storageHostname = storageUrl
  ? (() => { try { return new URL(storageUrl).hostname; } catch { return null; } })()
  : null;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.r2.dev" },
      { protocol: "https", hostname: "*.s3.amazonaws.com" },
      { protocol: "https", hostname: "*.s3.*.amazonaws.com" },
      ...(storageHostname
        ? [{ protocol: "https" as const, hostname: storageHostname }]
        : []),
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  serverExternalPackages: ["sharp"],
};

export default nextConfig;
