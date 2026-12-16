import { and, eq, ilike, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  bulkInsertRecipients,
  createCampaign,
  incrementCampaignCounts,
} from "@/lib/db/queries/campaign";
import { emailCampaigns } from "@/lib/db/schema";
import { renderEmailTemplate } from "@/lib/emails/stored-templates";
import {
  bulkDecisionCampaignName,
  type BulkDecisionOrigin,
  type BulkDecisionStatus,
} from "@/lib/bulk-decision-label";

type CampaignUser = {
  id: string;
  name: string;
  email: string;
};

async function findBulkDecisionCampaign(sessionId: string) {
  const [existing] = await db
    .select({ id: emailCampaigns.id })
    .from(emailCampaigns)
    .where(
      and(
        eq(emailCampaigns.source, "bulk_decision"),
        ilike(emailCampaigns.audienceFilter, `%${sessionId}%`),
      ),
    )
    .limit(1);
  return existing?.id;
}

export async function completeBulkDecisionSessionIfExists(sessionId: string) {
  const campaignId = await findBulkDecisionCampaign(sessionId);
  if (!campaignId) return;
  await finalizeBulkDecisionCampaign({
    campaignId,
    sentDelta: 0,
    failedDelta: 0,
    sessionComplete: true,
  });
}

export async function getOrCreateBulkDecisionCampaign(input: {
  sessionId: string;
  origin: BulkDecisionOrigin;
  status: BulkDecisionStatus;
  criteriaSummary?: string;
  actorId: string;
}) {
  // ponytail: ilike on the session UUID. Two parallel first batches for the same
  // session could insert twice; the UI sends batches one after another.
  const existingId = await findBulkDecisionCampaign(input.sessionId);
  if (existingId) return existingId;

  const rendered = await renderEmailTemplate(
    input.status === "accepted" ? "acceptance" : "rejection",
    "",
    "",
  );
  const campaign = await createCampaign({
    name: bulkDecisionCampaignName(input.origin, input.status),
    templateId: input.status === "accepted" ? "acceptance" : "rejection",
    subject: rendered.subject,
    customHtml: null,
    audienceFilter: JSON.stringify({
      preset: "bulk_decision",
      sessionId: input.sessionId,
      origin: input.origin,
      ...(input.criteriaSummary ? { criteriaSummary: input.criteriaSummary } : {}),
    }),
    totalRecipients: 0,
    status: "sending",
    source: "bulk_decision",
    createdById: null,
    approvedById: input.actorId,
    approvedAt: new Date(),
  });
  return campaign.id;
}

export async function logBulkDecisionRecipient(input: {
  campaignId: string;
  user: CampaignUser;
  ok: boolean;
  error?: string;
}) {
  await bulkInsertRecipients([
    {
      campaignId: input.campaignId,
      userId: input.user.id,
      email: input.user.email,
      name: input.user.name,
      status: input.ok ? "sent" : "failed",
      sentAt: new Date(),
      error: input.ok ? null : (input.error ?? "Email could not be sent."),
    },
  ]);
}

export async function finalizeBulkDecisionCampaign(input: {
  campaignId: string;
  sentDelta: number;
  failedDelta: number;
  sessionComplete: boolean;
}) {
  await incrementCampaignCounts(
    input.campaignId,
    input.sentDelta,
    input.failedDelta,
  );
  const now = new Date();
  await db
    .update(emailCampaigns)
    .set({
      totalRecipients: sql`${emailCampaigns.totalRecipients} + ${input.sentDelta + input.failedDelta}`,
      ...(input.sessionComplete
        ? { status: "completed", completedAt: now, sentAt: now }
        : {}),
      updatedAt: now,
    })
    .where(eq(emailCampaigns.id, input.campaignId));
}
