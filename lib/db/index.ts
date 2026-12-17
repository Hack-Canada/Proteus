import { Pool, types } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";

import * as schema from "./schema";

declare global {
  var _db: ReturnType<typeof drizzle<typeof schema>> | undefined;
}

// timestamp without time zone is UTC wall clock (session TimeZone is GMT).
types.setTypeParser(1114, (value: string) => new Date(`${value.replace(" ", "T")}Z`));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

export const db = globalThis._db || drizzle(pool, { schema });

if (process.env.NODE_ENV !== "production") {
  globalThis._db = db;
}

let decisionEmailColumn: Promise<unknown> | null = null;

export function ensureDecisionEmailColumn() {
  decisionEmailColumn ??= db.execute(sql`
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "decisionEmailSent" boolean
  `);
  return decisionEmailColumn;
}

let acceptanceGrantTable: Promise<unknown> | null = null;

export function ensureAcceptanceGrantTable() {
  acceptanceGrantTable ??= db.execute(sql`
    CREATE TABLE IF NOT EXISTS "acceptanceGrant" (
      "email" text PRIMARY KEY NOT NULL,
      "reason" text NOT NULL,
      "consumedAt" timestamp,
      "userId" text REFERENCES "user"("id") ON DELETE SET NULL,
      "createdAt" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL
    )
  `);
  return acceptanceGrantTable;
}
