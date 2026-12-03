/**
 * Copy last year's submitted applicants into the current database.
 *
 * Usage:
 *   LAST_YEAR_DATABASE_URL=postgresql://... tsx scripts/import-prior-year.ts
 *
 * Reads LAST_YEAR_DATABASE_URL and DATABASE_URL. Does not print either URL.
 * Safe to re-run: it replaces the priorYear snapshot.
 */

import { loadEnvConfig } from "@next/env";
import { neon, Pool } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";

import * as schema from "../lib/db/schema";

loadEnvConfig(process.cwd());

type SourceRow = {
  email: string;
  status: string;
  rsvped: boolean;
  checked_in: boolean;
};

function flag(value: unknown) {
  return value === true || value === "t" || value === "true";
}

function chunks<T>(rows: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

async function main() {
  const { assertPriorYearLabels } = await import("../lib/prior-year");
  assertPriorYearLabels();

  const sourceUrl = process.env.LAST_YEAR_DATABASE_URL;
  const destUrl = process.env.DATABASE_URL;
  if (!sourceUrl) {
    console.error("LAST_YEAR_DATABASE_URL is not set");
    process.exit(1);
  }
  if (!destUrl) {
    console.error("DATABASE_URL is not set");
    process.exit(1);
  }

  const source = neon(sourceUrl);
  const raw = await source`
    SELECT lower(trim(u.email)) AS email,
           u."applicationStatus" AS status,
           (u."rsvpAt" IS NOT NULL OR r.id IS NOT NULL) AS rsvped,
           EXISTS (
             SELECT 1 FROM "checkIn" c
             WHERE c."userId" = u.id
               AND c."eventName" = 'hackathon-check-in'
           ) AS checked_in
    FROM "user" u
    JOIN "hackerApplication" a
      ON a."userId" = u.id
     AND a."submissionStatus" = 'submitted'
    LEFT JOIN rsvp r ON r."userId" = u.id
  `;

  const rows = (raw as SourceRow[]).map((row) => ({
    email: row.email.trim().toLowerCase(),
    status: row.status,
    rsvped: flag(row.rsvped),
    checkedIn: flag(row.checked_in),
  }));

  if (rows.length === 0) {
    console.error("Last year returned no submitted applicants");
    process.exit(1);
  }

  const pool = new Pool({ connectionString: destUrl });
  const dest = drizzle(pool, { schema });

  try {
    await dest.execute(sql`
      CREATE TABLE IF NOT EXISTS "priorYear" (
        email text PRIMARY KEY,
        status text NOT NULL,
        rsvped boolean NOT NULL,
        "checkedIn" boolean NOT NULL
      )
    `);

    await dest.transaction(async (tx) => {
      await tx.delete(schema.priorYear);
      for (const chunk of chunks(rows, 500)) {
        await tx.insert(schema.priorYear).values(chunk);
      }
    });

    const counts = await dest
      .select({
        status: schema.priorYear.status,
        n: sql<number>`count(*)::int`,
        rsvped: sql<number>`count(*) filter (where ${schema.priorYear.rsvped})::int`,
        checkedIn: sql<number>`count(*) filter (where ${schema.priorYear.checkedIn})::int`,
      })
      .from(schema.priorYear)
      .groupBy(schema.priorYear.status);

    const total = counts.reduce((sum, row) => sum + Number(row.n), 0);
    if (total === 0) {
      console.error("priorYear snapshot is empty after import");
      process.exit(1);
    }

    console.log(`imported ${total}`);
    for (const row of counts) {
      console.log(
        `${row.status} ${row.n} (rsvp ${row.rsvped}, checked in ${row.checkedIn})`,
      );
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
