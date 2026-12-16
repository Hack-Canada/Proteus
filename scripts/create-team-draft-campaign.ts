import { createElement } from "react";
import { render } from "@react-email/render";
import { eq, sql } from "drizzle-orm";

import TeamDraftSubmittedEmail from "../components/Emails/TeamDraftSubmittedEmail";
import { db } from "../lib/db";
import {
  emailCampaignRecipients,
  emailCampaigns,
  users,
} from "../lib/db/schema";

const TITLE = "Team drafts we submitted";
const SUBJECT = "We got your team covered";

async function main() {
  const html = await render(
    createElement(TeamDraftSubmittedEmail, { firstName: "{firstName}" }),
  );
  if (!html.includes("{firstName}")) {
    throw new Error("Rendered email is missing the {firstName} token");
  }
  if (html.includes("EMAILS_ENABLED") || /ses\.sendEmail/.test(html)) {
    throw new Error("Rendered email looks like it would send");
  }

  const [existing] = await db
    .select({ id: emailCampaigns.id, status: emailCampaigns.status })
    .from(emailCampaigns)
    .where(eq(emailCampaigns.name, TITLE))
    .limit(1);
  if (existing) {
    console.log(`Already exists: ${existing.id} (${existing.status}). Nothing sent.`);
    return;
  }

  const [james] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, "james@hackcanada.org"))
    .limit(1);
  if (!james) throw new Error("James Cao admin user was not found");

  const result = await db.execute(sql`
    SELECT u.id AS "userId", u.name AS "name", u.email AS "email"
    FROM "auditLog" al
    JOIN "hackerApplication" ha ON ha.id = al."entityId"
    JOIN "user" u ON u.id = ha."userId"
    WHERE al."entityType" = 'hackerApplication'
      AND al.metadata LIKE '%promote-partial-team-drafts%'
    ORDER BY u.name
  `);

  const recipients = result.rows.map((row) => {
    const record = row as Record<string, unknown>;
    const userId = String(record.userId ?? record.userid ?? "");
    const name = String(record.name ?? "");
    const email = String(record.email ?? "");
    if (!userId || !name || !email) throw new Error("Recipient row is incomplete");
    return { userId, name, email };
  });

  const unique = new Set(recipients.map((row) => row.userId));
  if (unique.size !== 83 || recipients.length !== 83) {
    throw new Error(`Expected 83 recipients, found ${unique.size}`);
  }

  const campaign = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(emailCampaigns)
      .values({
        name: TITLE,
        templateId: "custom",
        subject: SUBJECT,
        customHtml: html,
        audienceFilter: JSON.stringify({
          preset: "fixed",
          note: "Only the people whose complete drafts were submitted. List fixed at creation.",
        }),
        totalRecipients: recipients.length,
        status: "pending_approval",
        source: "admin",
        createdById: james.id,
      })
      .returning({ id: emailCampaigns.id });
    if (!created) throw new Error("Campaign insert failed");

    await tx.insert(emailCampaignRecipients).values(
      recipients.map((row) => ({
        campaignId: created.id,
        userId: row.userId,
        email: row.email,
        name: row.name,
        status: "pending" as const,
      })),
    );
    return created;
  });

  console.log(`Campaign ${campaign.id} pending_approval, ${recipients.length} recipients. Nothing sent.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
