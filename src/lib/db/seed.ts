/**
 * Database seed — enables pgvector and seeds built-in format templates.
 * Run:  npx tsx src/lib/db/seed.ts
 */

import "dotenv/config";
import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { seedBuiltinFormats } from "@/lib/format-library/builtin-formats";
import * as schema from "./schema";

neonConfig.fetchConnectionCache = true;

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql, { schema });

async function main() {
  console.log("[seed] Enabling pgvector extension...");
  await sql`CREATE EXTENSION IF NOT EXISTS vector`;

  console.log("[seed] Seeding format templates...");
  await seedBuiltinFormats();

  console.log("[seed] Done.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[seed] Error:", err);
  process.exit(1);
});
