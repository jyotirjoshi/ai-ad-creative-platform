import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "./schema";

/**
 * Neon serverless Postgres driver — compatible with Vercel Edge and
 * serverless functions. No persistent connection pool needed.
 */
const sql = neon(process.env.DATABASE_URL!);

export const db = drizzle(sql, { schema });
export type DB = typeof db;
export { schema };
