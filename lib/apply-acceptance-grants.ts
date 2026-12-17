import { eq, sql } from "drizzle-orm";

import { db, ensureAcceptanceGrantTable } from "@/lib/db";
import { createAuditLog } from "@/lib/db/queries/audit-log";
import {
  bulkInsertRecipients,
  createCampaign,
  incrementCampaignCounts,
} from "@/lib/db/queries/campaign";
import { acceptanceGrants, emailCampaigns, hackerApplications, users } from "@/lib/db/schema";
import { canSendEmail } from "@/lib/email-switch";
import { renderEmailTemplate } from "@/lib/emails/stored-templates";
import { rsvpClockOnAcceptanceSend } from "@/lib/rsvp-window";
import { sendAcceptanceEmail } from "@/lib/ses";
import {
  GRANT_EMAIL_LIMIT,
  type GrantReason,
  grantShouldOverwrite,
  parseGrantEmails,
} from "@/lib/acceptance-grant";

type Actor = { id: string; name: string; email: string };

export type GrantApplyResult = {
  accepted: { email: string; name: string; emailed: boolean }[];
  alreadyAccepted: string[];
  noAccount: string[];
  invalid: string[];
  emailNote: string | null;
};

function reasonLabel(reason: GrantReason) {
  return reason === "ctf" ? "CTF" : "referral";
}

function firstName(name: string) {
  return name.split(" ")[0] || name;
}

export async function applyAcceptanceGrants(
  raw: string,
  reason: GrantReason,
  actor: Actor,
): Promise<GrantApplyResult> {
  const { emails, invalid } = parseGrantEmails(raw);
  if (emails.length === 0) {
    return {
      accepted: [],
      alreadyAccepted: [],
      noAccount: [],
      invalid,
      emailNote: null,
    };
  }
  if (emails.length > GRANT_EMAIL_LIMIT) {
    throw new Error(`Paste at most ${GRANT_EMAIL_LIMIT} emails at a time.`);
  }

  await ensureAcceptanceGrantTable();

  const matched = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      applicationStatus: users.applicationStatus,
      cancelledAt: users.cancelledAt,
      rsvpAt: users.rsvpAt,
    })
    .from(users)
    .where(
      sql`lower(${users.email}) in (${sql.join(
        emails.map((email) => sql`${email}`),
        sql`, `,
      )})`,
    );

  const byEmail = new Map(matched.map((row) => [row.email.trim().toLowerCase(), row]));
  const accepted: GrantApplyResult["accepted"] = [];
  const alreadyAccepted: string[] = [];
  const noAccount: string[] = [];
  const toEmail: { id: string; name: string; email: string; hasRsvp: boolean }[] = [];
  const label = reasonLabel(reason);
  const now = new Date();

  await db.transaction(async (tx) => {
    for (const email of emails) {
      const row = byEmail.get(email);
      await tx
        .insert(acceptanceGrants)
        .values({ email, reason, createdAt: now })
        .onConflictDoUpdate({
          target: acceptanceGrants.email,
          set: { reason },
        });

      await createAuditLog(
        {
          userId: actor.id,
          action: "create",
          entityType: "acceptanceGrant",
          entityId: email,
          newValue: { reason },
          metadata: {
            description: `${email} was granted acceptance (${label}) by ${actor.name}.`,
            reason,
            updatedBy: actor.email,
          },
        },
        tx,
      );

      if (!row) {
        await tx
          .update(acceptanceGrants)
          .set({ consumedAt: null, userId: null })
          .where(eq(acceptanceGrants.email, email));
        noAccount.push(email);
        continue;
      }

      await tx
        .update(acceptanceGrants)
        .set({ consumedAt: now, userId: row.id })
        .where(eq(acceptanceGrants.email, email));

      if (!grantShouldOverwrite(row.applicationStatus)) {
        alreadyAccepted.push(email);
        continue;
      }

      const clearedCancel = row.applicationStatus === "cancelled";
      await tx
        .update(users)
        .set({
          applicationStatus: "accepted",
          acceptedAt: now,
          decisionEmailSent: false,
          updatedAt: now,
          ...(clearedCancel ? { cancelledAt: null } : {}),
        })
        .where(eq(users.id, row.id));

      await tx
        .update(hackerApplications)
        .set({ internalResult: "accepted" })
        .where(eq(hackerApplications.userId, row.id));

      await createAuditLog(
        {
          userId: actor.id,
          action: "update",
          entityType: "user",
          entityId: row.id,
          previousValue: {
            applicationStatus: row.applicationStatus,
            ...(clearedCancel ? { cancelledAt: row.cancelledAt } : {}),
          },
          newValue: {
            applicationStatus: "accepted",
            decisionEmailSent: false,
            ...(clearedCancel ? { cancelledAt: null } : {}),
          },
          metadata: {
            description: `${firstName(row.name)} was accepted from a ${label} grant by ${actor.name}. Previous status was ${row.applicationStatus}.`,
            reason,
            updatedBy: actor.email,
          },
        },
        tx,
      );

      accepted.push({ email, name: row.name, emailed: false });
      toEmail.push({
        id: row.id,
        name: row.name,
        email: row.email,
        hasRsvp: row.rsvpAt != null,
      });
    }
  });

  let emailNote: string | null = null;
  if (toEmail.length > 0) {
    const gate = await canSendEmail();
    if (!gate.ok) {
      emailNote = "No acceptance emails were sent. These people stay in the accepted-not-emailed audience.";
    } else {
      const rendered = await renderEmailTemplate("acceptance", "", "");
      const campaign = await createCampaign({
        name: `Grant acceptance — ${label}`,
        templateId: "acceptance",
        subject: rendered.subject,
        customHtml: null,
        audienceFilter: JSON.stringify({ preset: "acceptance_grant", reason }),
        totalRecipients: 0,
        status: "sending",
        source: "admin",
        createdById: actor.id,
        approvedById: actor.id,
        approvedAt: now,
      });
      let sent = 0;
      let failed = 0;
      for (const user of toEmail) {
        try {
          const response = await sendAcceptanceEmail(firstName(user.name), user.email, user.id);
          if (response.error) {
            failed++;
            await bulkInsertRecipients([
              {
                campaignId: campaign.id,
                userId: user.id,
                email: user.email,
                name: user.name,
                status: "failed",
                sentAt: new Date(),
                error: response.error,
              },
            ]);
            continue;
          }
          const sentAt = new Date();
          const start = rsvpClockOnAcceptanceSend({
            decisionEmailSent: false,
            hasRsvp: user.hasRsvp,
            now: sentAt,
          });
          await db
            .update(users)
            .set({
              decisionEmailSent: true,
              ...(start ? { acceptedAt: start } : {}),
            })
            .where(eq(users.id, user.id));
          await bulkInsertRecipients([
            {
              campaignId: campaign.id,
              userId: user.id,
              email: user.email,
              name: user.name,
              status: "sent",
              sentAt,
              error: null,
            },
          ]);
          const listed = accepted.find((item) => item.email === user.email.trim().toLowerCase());
          if (listed) listed.emailed = true;
          sent++;
        } catch (error) {
          failed++;
          await bulkInsertRecipients([
            {
              campaignId: campaign.id,
              userId: user.id,
              email: user.email,
              name: user.name,
              status: "failed",
              sentAt: new Date(),
              error: error instanceof Error ? error.message : "Email could not be sent.",
            },
          ]).catch(() => undefined);
        }
      }
      await incrementCampaignCounts(campaign.id, sent, failed);
      await db
        .update(emailCampaigns)
        .set({
          totalRecipients: sent + failed,
          status: "completed",
          completedAt: new Date(),
          sentAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(emailCampaigns.id, campaign.id));
      if (failed > 0) {
        emailNote = `${failed} acceptance email${failed === 1 ? "" : "s"} failed. Those people stay in the accepted-not-emailed audience.`;
      }
    }
  }

  return { accepted, alreadyAccepted, noAccount, invalid, emailNote };
}
