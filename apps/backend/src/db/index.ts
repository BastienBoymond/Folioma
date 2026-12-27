import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { config } from "../config.js";
import * as schema from "./schema.js";

const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
});

export const db = drizzle(pool, { schema });

export async function connectDB(): Promise<void> {
  const client = await pool.connect();
  client.release();
  console.log("PostgreSQL connected");
}

/**
 * Get the next available ID for a table, bypassing PostgreSQL sequences.
 * Needed on shared hosting where the DB user lacks sequence permissions (Folioma started on one).
 */
export async function nextId(table: string): Promise<number> {
  const result = await pool.query(
    `SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM "${table}"`
  );
  return result.rows[0].next_id;
}

export async function closeDB(): Promise<void> { await pool.end(); }
