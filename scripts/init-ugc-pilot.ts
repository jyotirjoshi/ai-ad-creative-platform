import { loadEnvConfig } from "@next/env";
import { neon } from "@neondatabase/serverless";
loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const sql = neon(process.env.DATABASE_URL);
// Explicit opt-in for a dedicated pilot database; no real customers are seeded.
if (process.env.UGC_PILOT_MODE !== "true") throw new Error("Set UGC_PILOT_MODE=true to initialize the pilot");
const userId = "c321b37a-c154-43e0-93df-f741a23b9e75";
const workspaceId = "1fd663e6-e1ca-4caa-9350-585ff414a095";
await sql.transaction([
  sql`INSERT INTO users (id,email,name) VALUES (${userId},'pilot@inbff.invalid','Private pilot') ON CONFLICT (id) DO NOTHING`,
  sql`INSERT INTO workspaces (id,name,"ownerId") VALUES (${workspaceId},'InBFF private pilot',${userId}) ON CONFLICT (id) DO NOTHING`,
]);
console.log(`UGC_PILOT_USER_ID=${userId}\nUGC_PILOT_WORKSPACE_ID=${workspaceId}`);
