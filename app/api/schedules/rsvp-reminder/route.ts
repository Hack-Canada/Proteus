import { and, count, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { handleSchedule, Schedules } from "@vercel/schedules";

import { db } from "@/lib/db";
import { emailCampaigns, users } from "@/lib/db/schema";
import {
  bulkInsertRecipients,
  createCampaign,
  updateCampaign,
} from "@/lib/db/queries/campaign";
import { canSendEmail } from "@/lib/email-switch";
import {
  rsvpReminderDue,
  rsvpReminderScheduleOpen,
  torontoDate,
} from "@/lib/rsvp-window";
import { sendRSVPReminderEmail } from "@/lib/ses";
import { EMAIL_TEMPLATES } from "@/lib/validations/campaign";

export const maxDuration = 60;

const BUDGET_MS = 50_000;
const DELAY_MS = 150;
// ponytail: 10 runs per Toronto day. Past that, the next morning still sends while days left are 0-2.
const CHAIN_CAP = 10;
const SCHEDULE_NAME = "rsvp-reminder";
const SUBJECT =
  EMAIL_TEMPLATES.find((template) => template.id === "rsvp-reminder")?.subject ??
  "RSVP to keep your Hack Canada spot";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Send failed";
}

async function releaseClaim(userId: string) {
  await db
    .update(users)
    .set({ rsvpReminderSentAt: null })
    .where(eq(users.id, userId));
}

async function cronRunsToday(now: Date) {
  const day = torontoDate(now);
  const [row] = await db
    .select({ n: count() })
    .from(emailCampaigns)
    .where(
      and(
        eq(emailCampaigns.source, "cron"),
        eq(emailCampaigns.templateId, "rsvp-reminder"),
        sql`to_char((${emailCampaigns.createdAt} AT TIME ZONE 'UTC') AT TIME ZONE 'America/Toronto', 'YYYY-MM-DD') = ${day}`,
      ),
    );
  return Number(row?.n ?? 0);
}

export const POST = handleSchedule(async (metadata) => {
  console.log(
    `${metadata.name} run ${metadata.executionId} for ${metadata.scheduledAt.toISOString()}`,
  );

  if (!rsvpReminderScheduleOpen()) {
    try {
      await Schedules.disable({ name: SCHEDULE_NAME });
      console.log("RSVP reminder schedule disabled after 2026-12-31");
    } catch (error) {
      console.error("Failed to disable RSVP reminder schedule:", error);
    }
    return;
  }

  const gate = await canSendEmail();
  if (!gate.ok) {
    console.log(gate.error);
    return;
  }

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      acceptedAt: users.acceptedAt,
      rsvpReminderSentAt: users.rsvpReminderSentAt,
    })
    .from(users)
    .where(
      and(
        eq(users.applicationStatus, "accepted"),
        isNull(users.rsvpAt),
        isNotNull(users.acceptedAt),
      ),
    );

  const due = rows.filter(
    (user) =>
      user.acceptedAt && rsvpReminderDue(user.acceptedAt, user.rsvpReminderSentAt),
  );
  if (due.length === 0) {
    console.log("RSVP reminders: nobody due");
    return;
  }

  const started = Date.now();
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let unattempted = 0;
  let campaignId: string | null = null;

  for (let i = 0; i < due.length; i++) {
    if (Date.now() - started > BUDGET_MS) {
      unattempted = due.length - i;
      console.log(`Time budget reached with ${unattempted} people left.`);
      break;
    }

    const user = due[i];
    const claimed = await db
      .update(users)
      .set({ rsvpReminderSentAt: new Date() })
      .where(
        and(
          eq(users.id, user.id),
          eq(users.applicationStatus, "accepted"),
          isNull(users.rsvpAt),
          or(
            isNull(users.rsvpReminderSentAt),
            lt(users.rsvpReminderSentAt, users.acceptedAt),
          ),
        ),
      )
      .returning({ id: users.id });

    if (!claimed.length) {
      skipped++;
      continue;
    }

    if (!campaignId) {
      try {
        const campaign = await createCampaign({
          name: `RSVP reminder, 2 days left (${torontoDate(new Date())})`,
          templateId: "rsvp-reminder",
          subject: SUBJECT,
          customHtml: null,
          audienceFilter: "{}",
          totalRecipients: 0,
          status: "sending",
          source: "cron",
          createdById: null,
        });
        campaignId = campaign.id;
      } catch (error) {
        await releaseClaim(user.id);
        throw error;
      }
    }

    try {
      const result = await sendRSVPReminderEmail(
        user.name.split(" ")[0] || "Hacker",
        user.email,
        user.id,
      );
      if ("error" in result && result.error) throw new Error(result.error);
      sent++;
      await bulkInsertRecipients([
        {
          campaignId,
          userId: user.id,
          email: user.email,
          name: user.name,
          status: "sent",
          sentAt: new Date(),
        },
      ]);
    } catch (error) {
      failed++;
      const message = errorMessage(error);
      console.error(`Failed to send RSVP reminder to ${user.email}:`, error);
      try {
        await bulkInsertRecipients([
          {
            campaignId,
            userId: user.id,
            email: user.email,
            name: user.name,
            status: "failed",
            error: message,
          },
        ]);
      } catch (logError) {
        console.error("Failed to log RSVP reminder failure:", logError);
      }
      await releaseClaim(user.id);
    }

    if (i < due.length - 1) await delay(DELAY_MS);
  }

  if (!campaignId) {
    console.log(
      `RSVP reminders: due ${due.length}, sent 0, failed 0, skipped ${skipped}`,
    );
    return;
  }

  let continued = false;
  let chainCapped = false;
  if (unattempted > 0 && sent + failed > 0) {
    const runs = await cronRunsToday(new Date());
    if (runs >= CHAIN_CAP) {
      chainCapped = true;
      console.log(`RSVP reminder chain cap (${CHAIN_CAP}) reached.`);
    } else {
      try {
        await Schedules.invoke({ name: SCHEDULE_NAME });
        continued = true;
      } catch (error) {
        console.error("Failed to continue RSVP reminder schedule:", error);
      }
    }
  }

  await updateCampaign(campaignId, {
    status: "completed",
    sentCount: sent,
    failedCount: failed,
    totalRecipients: sent + failed,
    sentAt: new Date(),
    completedAt: new Date(),
    audienceFilter: JSON.stringify({
      kind: "cron",
      schedule: SCHEDULE_NAME,
      timezone: "America/Toronto",
      cron: "0 9 * * *",
      executionId: metadata.executionId,
      scheduledAt: metadata.scheduledAt.toISOString(),
      rule: "accepted, no RSVP, 0 to 2 days left, reminder not sent",
      due: due.length,
      skipped,
      unattempted,
      chainCapped,
      continued,
    }),
  });

  console.log(
    `RSVP reminders: due ${due.length}, sent ${sent}, failed ${failed}, skipped ${skipped}, left ${unattempted}`,
  );
});
