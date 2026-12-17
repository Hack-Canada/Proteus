import { db } from "@/lib/db";
import {
  applicationReviews,
  auditLogs,
  emailCampaignRecipients,
  emailCampaigns,
  rsvp,
  users,
} from "@/lib/db/schema";
import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import {
  eventHeadline,
  humanizeKey,
  readMeta,
  readValueDiff,
} from "@/components/logs/diff-values";
import { bulkDecisionCreatedByLabel } from "@/lib/bulk-decision-label";

export type ApplicationActivityEvent = {
  id: string;
  at: Date;
  summary: string;
  actorId: string | null;
  actorName: string;
};

type AuditBits = {
  entityType: string;
  previousValue: string | null;
  newValue: string | null;
  metadata: string | null;
};

function actorName(name: string | null | undefined) {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "Unknown";
}

function likeId(id: string) {
  return `%${id.replace(/[\\%_]/g, "\\$&")}%`;
}

function shortSubject(subject: string) {
  const text = subject.trim();
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}

export function emailActivityLabel(
  status: string,
  title: string | null,
  subject: string,
) {
  const label = title?.trim() || shortSubject(subject);
  return status === "failed" ? `Email failed: ${label}` : `Email sent: ${label}`;
}

export function summarizeAudit(log: AuditBits): string {
  const read = readValueDiff(log.previousValue, log.newValue);
  const meta = readMeta(log.metadata);
  let headline = eventHeadline(
    read.changes,
    read.unparsed,
    meta,
    humanizeKey(log.entityType),
  );
  const email = read.changes.find((change) => change.key === "decisionEmailSent");
  if (email && !/email/i.test(headline)) {
    const extra =
      email.after === "true" ? "Decision email sent." : "No decision email sent.";
    headline += `${/[.!?]$/.test(headline) ? " " : ". "}${extra}`;
  }
  return headline;
}

function selfCheck() {
  const summary = summarizeAudit({
    entityType: "user",
    previousValue: JSON.stringify({ applicationStatus: "pending" }),
    newValue: JSON.stringify({
      applicationStatus: "accepted",
      decisionEmailSent: false,
    }),
    metadata: JSON.stringify({
      description: "Ada's application was accepted by Sam",
    }),
  });
  if (
    summary !==
    "Ada's application was accepted by Sam. No decision email sent."
  ) {
    throw new Error(`activity summary self-check failed: ${summary}`);
  }
  if (
    emailActivityLabel("sent", "First acceptance email", "Hello") !==
    "Email sent: First acceptance email"
  ) {
    throw new Error("activity email title");
  }
  if (emailActivityLabel("failed", "  ", "Hello there") !== "Email failed: Hello there") {
    throw new Error("activity email subject fallback");
  }
}

selfCheck();

export async function getUserActivity(input: {
  userId: string;
  email: string;
  name: string;
}) {
  return loadActivity({
    userId: input.userId,
    email: input.email,
    applicationId: null,
    applicantName: input.name,
    createdAt: null,
  });
}

export async function getApplicationActivity(input: {
  userId: string;
  applicationId: string;
  applicantName: string;
  createdAt: Date;
  email: string;
}): Promise<ApplicationActivityEvent[]> {
  return loadActivity(input);
}

async function loadActivity(input: {
  userId: string;
  email: string;
  applicationId: string | null;
  applicantName: string;
  createdAt: Date | null;
}): Promise<ApplicationActivityEvent[]> {
  const { userId, email, applicationId, applicantName, createdAt } = input;
  const grantEmail = email.trim().toLowerCase();

  try {
    const [logs, reviews, emails, rsvpRow, userRow] = await Promise.all([
      db
        .select({
          id: auditLogs.id,
          entityType: auditLogs.entityType,
          previousValue: auditLogs.previousValue,
          newValue: auditLogs.newValue,
          metadata: auditLogs.metadata,
          createdAt: auditLogs.createdAt,
          actorId: auditLogs.userId,
          actorName: users.name,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.userId))
        .where(
          or(
            and(
              eq(auditLogs.entityType, "user"),
              eq(auditLogs.entityId, userId),
              or(
                ilike(auditLogs.newValue, "%applicationStatus%"),
                ilike(auditLogs.previousValue, "%applicationStatus%"),
              ),
            ),
            and(
              eq(auditLogs.entityType, "travelReimbursement"),
              eq(auditLogs.entityId, userId),
            ),
            and(
              eq(auditLogs.entityType, "hackerApplication"),
              or(
                applicationId ? eq(auditLogs.entityId, applicationId) : undefined,
                eq(auditLogs.entityId, userId),
              ),
            ),
            and(
              eq(auditLogs.entityType, "bulk-status-update"),
              ilike(auditLogs.entityId, likeId(userId)),
            ),
            and(
              eq(auditLogs.entityType, "acceptanceGrant"),
              eq(auditLogs.entityId, grantEmail),
            ),
          ),
        )
        .orderBy(desc(auditLogs.createdAt)),
      applicationId
        ? db
            .select({
              id: applicationReviews.id,
              rating: applicationReviews.rating,
              createdAt: applicationReviews.createdAt,
              actorId: users.id,
              actorName: users.name,
            })
            .from(applicationReviews)
            .innerJoin(users, eq(users.id, applicationReviews.reviewerId))
            .where(eq(applicationReviews.applicationId, applicationId))
        : Promise.resolve([]),
      db
        .select({
          id: emailCampaignRecipients.id,
          status: emailCampaignRecipients.status,
          sentAt: emailCampaignRecipients.sentAt,
          title: emailCampaigns.name,
          subject: emailCampaigns.subject,
          source: emailCampaigns.source,
          audienceFilter: emailCampaigns.audienceFilter,
          actorId: emailCampaigns.createdById,
          actorName: users.name,
        })
        .from(emailCampaignRecipients)
        .innerJoin(
          emailCampaigns,
          eq(emailCampaigns.id, emailCampaignRecipients.campaignId),
        )
        .leftJoin(users, eq(users.id, emailCampaigns.createdById))
        .where(
          and(
            eq(emailCampaignRecipients.userId, userId),
            inArray(emailCampaignRecipients.status, ["sent", "failed"]),
          ),
        ),
      db
        .select({ createdAt: rsvp.createdAt })
        .from(rsvp)
        .where(eq(rsvp.userId, userId))
        .limit(1),
      db
        .select({ cancelledAt: users.cancelledAt })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
    ]);

    const events: ApplicationActivityEvent[] = [];
    if (applicationId && createdAt) {
      events.push({
        id: `created-${applicationId}`,
        at: createdAt,
        summary: "Application created",
        actorId: userId,
        actorName: actorName(applicantName),
      });
    }

    for (const log of logs) {
      events.push({
        id: log.id,
        at: log.createdAt,
        summary: summarizeAudit(log),
        actorId: log.actorId,
        actorName: actorName(log.actorName),
      });
    }

    for (const review of reviews) {
      events.push({
        id: review.id,
        at: review.createdAt,
        summary: `Rated ${review.rating}/10`,
        actorId: review.actorId,
        actorName: actorName(review.actorName),
      });
    }

    for (const email of emails) {
      const when = email.sentAt;
      if (!when) continue;
      events.push({
        id: email.id,
        at: when,
        summary: emailActivityLabel(email.status, email.title, email.subject),
        actorId: email.actorId,
        actorName:
          email.source === "cron"
            ? "Automated Cron"
            : email.source === "bulk_decision"
              ? bulkDecisionCreatedByLabel(email.audienceFilter)
              : actorName(email.actorName),
      });
    }

    const rsvpAt = rsvpRow[0]?.createdAt;
    if (rsvpAt) {
      events.push({
        id: `rsvp-${userId}`,
        at: rsvpAt,
        summary: "Submitted RSVP",
        actorId: userId,
        actorName: actorName(applicantName),
      });
    }

    const cancelledAt = userRow[0]?.cancelledAt;
    if (cancelledAt) {
      events.push({
        id: `cancelled-${userId}`,
        at: cancelledAt,
        summary: "Cancelled RSVP",
        actorId: userId,
        actorName: actorName(applicantName),
      });
    }

    // ponytail: newest 50. Paginate if one applicant ever collects more.
    return events
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 50);
  } catch (error) {
    console.log("Error fetching application activity", error);
    return [];
  }
}
