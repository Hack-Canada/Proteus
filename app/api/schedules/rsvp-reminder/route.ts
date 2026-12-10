import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { handleSchedule, Schedules } from "@vercel/schedules";

import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { canSendEmail } from "@/lib/email-switch";
import { rsvpDaysLeft, rsvpReminderScheduleOpen } from "@/lib/rsvp-window";
import { sendRSVPReminderEmail } from "@/lib/ses";

export const maxDuration = 60;

const BUDGET_MS = 50_000;
const DELAY_MS = 150;
const SCHEDULE_NAME = "rsvp-reminder";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    })
    .from(users)
    .where(
      and(
        eq(users.applicationStatus, "accepted"),
        isNull(users.rsvpAt),
        isNotNull(users.acceptedAt),
      ),
    );

  // ponytail: exact day-2 match. A missed run is not retried the next day.
  const due = rows.filter(
    (user) => user.acceptedAt && rsvpDaysLeft(user.acceptedAt) === 2,
  );
  const started = Date.now();
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (let i = 0; i < due.length; i++) {
    if (Date.now() - started > BUDGET_MS) {
      console.log(`Time budget reached with ${due.length - i} people left.`);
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

    try {
      const result = await sendRSVPReminderEmail(
        user.name.split(" ")[0] || "Hacker",
        user.email,
        user.id,
      );
      if ("error" in result && result.error) throw new Error(result.error);
      sent++;
    } catch (error) {
      failed++;
      console.error(`Failed to send RSVP reminder to ${user.email}:`, error);
      await db
        .update(users)
        .set({ rsvpReminderSentAt: null })
        .where(eq(users.id, user.id));
    }

    if (i < due.length - 1) await delay(DELAY_MS);
  }

  console.log(
    `RSVP reminders: due ${due.length}, sent ${sent}, failed ${failed}, skipped ${skipped}`,
  );
});
