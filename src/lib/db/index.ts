import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "./schema";

/**
 * Neon serverless Postgres — lazy singleton so the build
 * doesn't fail when DATABASE_URL isn't set at build time.
 */
function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  const sql = neon(url);
  return drizzle(sql, { schema });
}

type DrizzleDb = ReturnType<typeof createDb>;

let _instance: DrizzleDb | undefined;

function getInstance(): DrizzleDb {
  if (!_instance) _instance = createDb();
  return _instance;
}

// Proxy so callers use `db.select()...` syntax unchanged.
// The instance is created on first access, not at import time.
export const db: DrizzleDb = new Proxy({} as DrizzleDb, {
  get(_t, prop: string | symbol) {
    const inst = getInstance();
    const val = (inst as unknown as Record<string | symbol, unknown>)[prop];
    return typeof val === "function" ? (val as Function).bind(inst) : val;
  },
});

export type DB = DrizzleDb;
export { schema };

export { getInstance as getDatabase };
