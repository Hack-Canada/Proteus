import { CopyObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { and, count, eq, inArray, sql } from "drizzle-orm";

import { createAuditLog } from "../lib/db/queries/audit-log";
import { db } from "../lib/db";
import {
  hackerApplications,
  teamMembers,
  users,
} from "../lib/db/schema";
import { resumeBucket, s3Client } from "../lib/storage/s3";

// ponytail: pending objects are copied, not deleted. Same ceiling as finalizeResume.
function finalizedResumeKey(userId: string, pendingKey: string) {
  if (!userId || !pendingKey || pendingKey.includes("..") || pendingKey.startsWith("/")) {
    return null;
  }
  const prefix = `pending/${userId}/`;
  if (!pendingKey.startsWith(prefix)) return null;
  const file = pendingKey.slice(prefix.length);
  if (!file || file.includes("/")) return null;
  return `resumes/${userId}/${file}`;
}

function assertKey() {
  const id = "user-1";
  const pending = `pending/${id}/abc.pdf`;
  if (finalizedResumeKey(id, pending) !== `resumes/${id}/abc.pdf`) {
    throw new Error("finalize path");
  }
  if (finalizedResumeKey(id, `pending/${id}/../x.pdf`) !== null) {
    throw new Error("finalize traversal");
  }
  if (finalizedResumeKey(id, `pending/other/abc.pdf`) !== null) {
    throw new Error("foreign pending key");
  }
  if (finalizedResumeKey(id, `pending/${id}/nested/x.pdf`) !== null) {
    throw new Error("nested pending key");
  }
}

assertKey();

type Eligible = {
  userId: string;
  applicationId: string;
  name: string;
  email: string;
  teamId: string;
  teamName: string;
  resume: string | null;
};

type ResumeState = "pending" | "missing object" | "none" | "final";

function cell(row: Record<string, unknown>, name: string) {
  const value = row[name] ?? row[name.toLowerCase()];
  return value == null ? null : String(value);
}

async function loadEligible(): Promise<Eligible[]> {
  const result = await db.execute(sql`
    SELECT
      u.id AS "userId",
      ha.id AS "applicationId",
      u.name AS "name",
      u.email AS "email",
      t.id AS "teamId",
      t.name AS "teamName",
      ha.resume AS "resume"
    FROM team t
    JOIN "teamMember" tm ON tm."teamId" = t.id
    JOIN "user" u ON u.id = tm."userId"
    JOIN "hackerApplication" ha ON ha."userId" = tm."userId"
    WHERE ha."applicationType" = 'team'
      AND ha."submissionStatus" = 'draft'
      AND u."applicationStatus" = 'not_applied'
      AND ha."firstName" <> ''
      AND ha."lastName" <> ''
      AND ha.age IS NOT NULL
      AND ha.school <> ''
      AND ha.country <> ''
      AND ha."levelOfStudy" <> ''
      AND ha."mlhCheckbox1" IS TRUE
      AND ha."mlhCheckbox2" IS TRUE
      AND NULLIF(tm."marsAnswer", '') IS NOT NULL
      AND NULLIF(t.essay, '') IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM "teamMember" other
        JOIN "hackerApplication" oha ON oha."userId" = other."userId"
        WHERE other."teamId" = t.id
          AND oha."applicationType" = 'team'
          AND oha."submissionStatus" = 'submitted'
      )
    ORDER BY t.name, u.name
  `);
  return result.rows.map((row) => {
    const record = row as Record<string, unknown>;
    const userId = cell(record, "userId");
    const applicationId = cell(record, "applicationId");
    const name = cell(record, "name");
    const email = cell(record, "email");
    const teamId = cell(record, "teamId");
    const teamName = cell(record, "teamName");
    if (!userId || !applicationId || !name || !email || !teamId || !teamName) {
      throw new Error("Eligible row is missing a field");
    }
    return {
      userId,
      applicationId,
      name,
      email,
      teamId,
      teamName,
      resume: cell(record, "resume"),
    };
  });
}

async function partialTeamIds() {
  const result = await db.execute(sql`
    SELECT t.id AS "teamId"
    FROM team t
    JOIN "teamMember" tm ON tm."teamId" = t.id
    LEFT JOIN "hackerApplication" ha ON ha."userId" = tm."userId"
    GROUP BY t.id
    HAVING COUNT(*) FILTER (
        WHERE ha."applicationType" = 'team' AND ha."submissionStatus" = 'submitted'
      ) > 0
      AND COUNT(*) FILTER (
        WHERE ha."applicationType" = 'team' AND ha."submissionStatus" = 'draft'
      ) > 0
  `);
  return result.rows.map((row) => {
    const id = cell(row as Record<string, unknown>, "teamId");
    if (!id) throw new Error("Partial team is missing an id");
    return id;
  });
}

async function draftsOnTeams(teamIds: string[]) {
  if (teamIds.length === 0) return 0;
  const [row] = await db
    .select({ count: count() })
    .from(teamMembers)
    .innerJoin(
      hackerApplications,
      eq(hackerApplications.userId, teamMembers.userId),
    )
    .where(
      and(
        inArray(teamMembers.teamId, teamIds),
        eq(hackerApplications.applicationType, "team"),
        eq(hackerApplications.submissionStatus, "draft"),
      ),
    );
  return Number(row?.count ?? 0);
}

function s3ErrorStatus(error: unknown) {
  const named = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return { name: named.name, status: named.$metadata?.httpStatusCode };
}

async function objectExists(key: string) {
  try {
    await s3Client.send(
      new HeadObjectCommand({ Bucket: resumeBucket(), Key: key }),
    );
    return true;
  } catch (error) {
    const { name, status } = s3ErrorStatus(error);
    if (status === 404 || name === "NotFound" || name === "NoSuchKey") return false;
    throw error;
  }
}

async function resumeState(row: Eligible): Promise<ResumeState> {
  const key = row.resume?.trim() ?? "";
  if (!key) return "none";
  if (key.startsWith(`resumes/${row.userId}/`)) return "final";
  const dest = finalizedResumeKey(row.userId, key);
  if (!dest) throw new Error(`Unexpected resume key for ${row.email}`);
  return (await objectExists(key)) ? "pending" : "missing object";
}

async function copyPendingResume(userId: string, key: string) {
  const dest = finalizedResumeKey(userId, key);
  if (!dest) throw new Error("Invalid resume");
  if (!(await objectExists(key))) return null;

  const encoded = key.split("/").map(encodeURIComponent).join("/");
  try {
    await s3Client.send(
      new CopyObjectCommand({
        Bucket: resumeBucket(),
        CopySource: `${resumeBucket()}/${encoded}`,
        Key: dest,
      }),
    );
  } catch (error) {
    if (!(await objectExists(dest))) throw error;
  }
  return dest;
}

async function promote(row: Eligible, actorId: string, nextResume: string | null) {
  await db.transaction(async (tx) => {
    const [application] = await tx
      .update(hackerApplications)
      .set({
        submissionStatus: "submitted",
        isTeam: true,
        resumeUrl: nextResume,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(hackerApplications.id, row.applicationId),
          eq(hackerApplications.submissionStatus, "draft"),
          eq(hackerApplications.applicationType, "team"),
        ),
      )
      .returning({ id: hackerApplications.id });
    if (!application) throw new Error("application is no longer a draft");

    const [user] = await tx
      .update(users)
      .set({
        applicationStatus: "pending",
        updatedAt: new Date(),
      })
      .where(
        and(eq(users.id, row.userId), eq(users.applicationStatus, "not_applied")),
      )
      .returning({ id: users.id });
    if (!user) throw new Error("user is no longer not_applied");

    await createAuditLog(
      {
        userId: actorId,
        action: "update",
        entityType: "hackerApplication",
        entityId: row.applicationId,
        previousValue: {
          submissionStatus: "draft",
          applicationStatus: "not_applied",
          resume: row.resume,
        },
        newValue: {
          submissionStatus: "submitted",
          applicationStatus: "pending",
          isTeam: true,
          resume: nextResume,
        },
        metadata: {
          script: "promote-partial-team-drafts",
          reason:
            "Team-track draft promoted after close because a teammate already submitted",
        },
      },
      tx,
    );
  });
}

async function main() {
  const apply = process.argv.includes("--apply");
  const teams = await partialTeamIds();
  const eligible = await loadEligible();
  const states = new Map<ResumeState, number>();

  console.log(apply ? "APPLY" : "DRY RUN");
  console.log(`Partial teams: ${teams.length}`);
  console.log(`Eligible drafts: ${eligible.length}`);

  for (const row of eligible) {
    const state = await resumeState(row);
    states.set(state, (states.get(state) ?? 0) + 1);
    console.log(`${row.teamName}\t${row.name} <${row.email}>\t${state}`);
  }

  console.log(
    `Resume states: pending ${states.get("pending") ?? 0}, missing object ${states.get("missing object") ?? 0}, none ${states.get("none") ?? 0}, final ${states.get("final") ?? 0}`,
  );

  if (!apply) {
    const remaining = await draftsOnTeams(teams);
    console.log(
      `Team-track drafts still on those teams: ${remaining} (${remaining - eligible.length} would stay drafts)`,
    );
    return;
  }

  const [actor] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.role, "admin"))
    .limit(1);
  if (!actor) throw new Error("No admin user to attribute the audit log");
  console.log(`Audit actor: ${actor.email}`);

  let promoted = 0;
  for (const row of eligible) {
    const key = row.resume?.trim() ?? "";
    let nextResume: string | null = key || null;
    if (key && !key.startsWith(`resumes/${row.userId}/`)) {
      const copied = await copyPendingResume(row.userId, key);
      nextResume = copied;
      if (!copied) console.log(`Resume missing, submitting without it: ${row.email}`);
    }
    await promote(row, actor.id, nextResume);
    promoted += 1;
  }

  const remaining = await draftsOnTeams(teams);
  console.log(`Promoted: ${promoted}`);
  console.log(`Team-track drafts still on those teams: ${remaining}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
