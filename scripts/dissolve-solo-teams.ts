import { and, eq, sql } from "drizzle-orm";

import { createAuditLog } from "../lib/db/queries/audit-log";
import { db } from "../lib/db";
import { hackerApplications, users } from "../lib/db/schema";

type Track = "quick" | "normal";

type SoloDraft = {
  userId: string;
  applicationId: string;
  teamId: string;
  teamName: string;
  email: string;
  previousType: string;
  nextType: Track;
  complete: boolean;
};

function filled(value: string | null | undefined) {
  return Boolean(value && value.trim() && value.trim() !== "Other (please specify)");
}

function nextTrack(shortAnswer1: string | null, shortAnswer2: string | null): Track {
  return filled(shortAnswer1) && filled(shortAnswer2) ? "normal" : "quick";
}

function isComplete(row: {
  nextType: Track;
  firstName: string | null;
  lastName: string | null;
  age: number | null;
  school: string | null;
  country: string | null;
  levelOfStudy: string | null;
  mlhCheckbox1: boolean | null;
  mlhCheckbox2: boolean | null;
  needsTravel: boolean | null;
  travelAmount: number | null;
  travelFrom: string | null;
  shortAnswer1: string | null;
  shortAnswer2: string | null;
}) {
  const profile =
    filled(row.firstName) &&
    filled(row.lastName) &&
    row.age != null &&
    filled(row.school) &&
    filled(row.country) &&
    filled(row.levelOfStudy) &&
    row.mlhCheckbox1 === true &&
    row.mlhCheckbox2 === true &&
    (row.needsTravel !== true ||
      (row.travelAmount != null && filled(row.travelFrom)));
  if (!profile) return false;
  if (row.nextType === "normal") {
    return filled(row.shortAnswer1) && filled(row.shortAnswer2);
  }
  return true;
}

function assertRules() {
  if (nextTrack("a", "b") !== "normal") throw new Error("both answers are normal");
  if (nextTrack("a", "") !== "quick") throw new Error("one answer is quick");
  if (nextTrack(null, null) !== "quick") throw new Error("no answers are quick");
  const base = {
    nextType: "quick" as Track,
    firstName: "A",
    lastName: "B",
    age: 20,
    school: "U of T",
    country: "Canada",
    levelOfStudy: "Undergraduate",
    mlhCheckbox1: true,
    mlhCheckbox2: true,
    needsTravel: false,
    travelAmount: null,
    travelFrom: null,
    shortAnswer1: null,
    shortAnswer2: null,
  };
  if (!isComplete(base)) throw new Error("quick profile is complete");
  if (isComplete({ ...base, school: "Other (please specify)" })) {
    throw new Error("unspecified school is incomplete");
  }
  if (isComplete({ ...base, nextType: "normal" })) {
    throw new Error("normal needs both answers");
  }
  if (!isComplete({ ...base, nextType: "normal", shortAnswer1: "one", shortAnswer2: "two" })) {
    throw new Error("normal with answers is complete");
  }
}

assertRules();

function cell(row: Record<string, unknown>, name: string) {
  const value = row[name] ?? row[name.toLowerCase()];
  return value == null ? null : value;
}

function text(row: Record<string, unknown>, name: string) {
  const value = cell(row, name);
  return value == null ? null : String(value);
}

function bool(row: Record<string, unknown>, name: string) {
  const value = cell(row, name);
  return value === true || value === "t" || value === "true";
}

function num(row: Record<string, unknown>, name: string) {
  const value = cell(row, name);
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function loadDrafts(): Promise<SoloDraft[]> {
  const result = await db.execute(sql`
    SELECT
      u.id AS "userId",
      u.email AS "email",
      ha.id AS "applicationId",
      ha."applicationType" AS "previousType",
      ha."firstName" AS "firstName",
      ha."lastName" AS "lastName",
      ha.age AS "age",
      ha.school AS "school",
      ha.country AS "country",
      ha."levelOfStudy" AS "levelOfStudy",
      ha."mlhCheckbox1" AS "mlhCheckbox1",
      ha."mlhCheckbox2" AS "mlhCheckbox2",
      ha."needsTravelReimbursement" AS "needsTravel",
      ha."travelAmount" AS "travelAmount",
      ha."travelFrom" AS "travelFrom",
      ha."shortAnswer1" AS "shortAnswer1",
      ha."shortAnswer2" AS "shortAnswer2",
      t.id AS "teamId",
      t.name AS "teamName"
    FROM team t
    JOIN "teamMember" tm ON tm."teamId" = t.id
    JOIN "user" u ON u.id = tm."userId"
    JOIN "hackerApplication" ha ON ha."userId" = tm."userId"
    WHERE ha."submissionStatus" = 'draft'
      AND (
        SELECT COUNT(*) FROM "teamMember" other WHERE other."teamId" = t.id
      ) = 1
    ORDER BY t.name
  `);

  return result.rows.map((raw) => {
    const row = raw as Record<string, unknown>;
    const userId = text(row, "userId");
    const applicationId = text(row, "applicationId");
    const teamId = text(row, "teamId");
    const teamName = text(row, "teamName");
    const email = text(row, "email");
    const previousType = text(row, "previousType") ?? "";
    if (!userId || !applicationId || !teamId || !teamName || !email) {
      throw new Error("Solo draft row is missing a field");
    }
    const shortAnswer1 = text(row, "shortAnswer1");
    const shortAnswer2 = text(row, "shortAnswer2");
    const nextType = nextTrack(shortAnswer1, shortAnswer2);
    return {
      userId,
      applicationId,
      teamId,
      teamName,
      email,
      previousType,
      nextType,
      complete: isComplete({
        nextType,
        firstName: text(row, "firstName"),
        lastName: text(row, "lastName"),
        age: num(row, "age"),
        school: text(row, "school"),
        country: text(row, "country"),
        levelOfStudy: text(row, "levelOfStudy"),
        mlhCheckbox1: bool(row, "mlhCheckbox1"),
        mlhCheckbox2: bool(row, "mlhCheckbox2"),
        needsTravel: bool(row, "needsTravel"),
        travelAmount: num(row, "travelAmount"),
        travelFrom: text(row, "travelFrom"),
        shortAnswer1,
        shortAnswer2,
      }),
    };
  });
}

async function submittedSoloCount() {
  const result = await db.execute(sql`
    SELECT COUNT(*)::int AS count
    FROM team t
    JOIN "teamMember" tm ON tm."teamId" = t.id
    JOIN "hackerApplication" ha ON ha."userId" = tm."userId"
    WHERE ha."submissionStatus" = 'submitted'
      AND (SELECT COUNT(*) FROM "teamMember" other WHERE other."teamId" = t.id) = 1
  `);
  return Number(cell(result.rows[0] as Record<string, unknown>, "count") ?? 0);
}

async function largerTeamCount() {
  const result = await db.execute(sql`
    SELECT COUNT(*)::int AS count
    FROM (
      SELECT "teamId" FROM "teamMember" GROUP BY "teamId" HAVING COUNT(*) >= 2
    ) sized
  `);
  return Number(cell(result.rows[0] as Record<string, unknown>, "count") ?? 0);
}

async function dissolve(row: SoloDraft, actorId: string) {
  await db.transaction(async (tx) => {
    const [application] = await tx
      .update(hackerApplications)
      .set({
        applicationType: row.nextType,
        isTeam: false,
        submissionStatus: "submitted",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(hackerApplications.id, row.applicationId),
          eq(hackerApplications.submissionStatus, "draft"),
        ),
      )
      .returning({ id: hackerApplications.id });
    if (!application) throw new Error(`${row.email} is no longer a draft`);

    const [user] = await tx
      .update(users)
      .set({
        applicationStatus: "pending",
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, row.userId), eq(users.applicationStatus, "not_applied")))
      .returning({ id: users.id });
    if (!user) throw new Error(`${row.email} is no longer not_applied`);

    const deleted = await tx.execute(sql`
      DELETE FROM team
      WHERE id = ${row.teamId}
        AND (SELECT COUNT(*) FROM "teamMember" WHERE "teamId" = ${row.teamId}) = 1
      RETURNING id
    `);
    if (deleted.rows.length !== 1) {
      throw new Error(`${row.teamName} is no longer a one-person team`);
    }

    await createAuditLog(
      {
        userId: actorId,
        action: "update",
        entityType: "hackerApplication",
        entityId: row.applicationId,
        previousValue: {
          applicationType: row.previousType,
          submissionStatus: "draft",
          isTeam: true,
        },
        newValue: {
          applicationType: row.nextType,
          submissionStatus: "submitted",
          isTeam: false,
        },
        metadata: {
          script: "dissolve-solo-teams",
          deletedTeamId: row.teamId,
          reason: "Solo draft dissolved into a complete quick or normal application",
        },
      },
      tx,
    );
  });
}

async function main() {
  const apply = process.argv.includes("--apply");
  const drafts = await loadDrafts();
  const skipped = await submittedSoloCount();
  const largerBefore = await largerTeamCount();
  const quick = drafts.filter((row) => row.complete && row.nextType === "quick");
  const normal = drafts.filter((row) => row.complete && row.nextType === "normal");
  const incomplete = drafts.filter((row) => !row.complete);

  console.log(apply ? "APPLY" : "DRY RUN");
  console.log(`Solo drafts: ${drafts.length}`);
  console.log(`Submit as quick: ${quick.length}`);
  console.log(`Submit as normal: ${normal.length}`);
  console.log(`Leave as draft: ${incomplete.length}`);
  console.log(`Submitted solo teams skipped: ${skipped}`);
  console.log(`Teams of 2 or more: ${largerBefore}`);

  for (const row of incomplete) {
    console.log(`Incomplete, team kept: ${row.teamName} <${row.email}>`);
  }

  if (!apply) return;

  const [actor] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.role, "admin"))
    .limit(1);
  if (!actor) throw new Error("No admin user to attribute the audit log");

  let submitted = 0;
  for (const row of drafts) {
    if (!row.complete) continue;
    await dissolve(row, actor.id);
    submitted += 1;
  }

  const remainingDrafts = await loadDrafts();
  const skippedAfter = await submittedSoloCount();
  const largerAfter = await largerTeamCount();
  console.log(`Submitted: ${submitted}`);
  console.log(`Solo drafts remaining: ${remainingDrafts.length}`);
  console.log(`Submitted solo teams still there: ${skippedAfter}`);
  console.log(`Teams of 2 or more: ${largerAfter}`);
  if (largerAfter !== largerBefore) {
    throw new Error("A team of 2 or more was removed");
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
