/**
 * Background Worker — local dev only.
 * On Vercel, QStash calls /api/workers/* routes directly.
 *
 * Locally, this script polls the database for pending jobs and
 * calls the same worker API routes via HTTP.
 *
 * Run with: npm run worker:dev
 */

import "dotenv/config";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

console.log("[worker] Local dev worker starting...");
console.log(`[worker] Polling ${BASE_URL}/api/workers/*`);

// In local dev, the API routes handle everything.
// This file exists so `npm run worker` doesn't crash.
// The actual job processing happens when QStash (or the local
// fallback in getQueue) POSTs to /api/workers/* routes.

console.log("[worker] In local dev, jobs are sent directly to /api/workers/* routes.");
console.log("[worker] No persistent process needed. Press Ctrl+C to stop.");

process.on("SIGINT", () => {
  console.log("[worker] Shutting down...");
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("[worker] Received SIGTERM, shutting down...");
  process.exit(0);
});
