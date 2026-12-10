import { render } from "@react-email/render";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

import AcceptanceEmail from "@/components/Emails/AcceptanceEmail";
import HackathonPrepEmail from "@/components/Emails/HackathonPrepEmail";
import OnboardingEmail from "@/components/Emails/OnboardingEmail";
import RejectionEmail from "@/components/Emails/RejectionEmail";
import ReminderEmail from "@/components/Emails/ReminderEmail";
import { RsvpCancelEmail, RsvpConfirmEmail } from "@/components/Emails/RsvpEmails";
import RSVPReminder from "@/components/Emails/RSVPReminder";
import { createAuditLog } from "@/lib/db/queries/audit-log";
import { db } from "@/lib/db";
import { emailTemplateRevisions, users } from "@/lib/db/schema";
import { EMAIL_TEMPLATES } from "@/lib/validations/campaign";
import { applyEmailTokens, ownReviewBlock } from "@/lib/emails/template-tokens";
import { rsvpDeadlinePhrase } from "@/lib/rsvp-window";

const HTML_MAX = 300_000;
const SUBJECT_MAX = 200;

export const CODE_TEMPLATES = EMAIL_TEMPLATES.filter((template) => template.id !== "custom");

export type CodeTemplateId = (typeof CODE_TEMPLATES)[number]["id"];

export function isCodeTemplate(id: string): id is CodeTemplateId {
  return CODE_TEMPLATES.some((template) => template.id === id);
}

let tableReady: Promise<unknown> | null = null;

function ensureEmailTemplateTable() {
  tableReady ??= (async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "emailTemplateRevision" (
        "id" text PRIMARY KEY,
        "templateId" text NOT NULL,
        "subject" text NOT NULL,
        "html" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "proposedById" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
        "reviewedById" text REFERENCES "user"("id") ON DELETE SET NULL,
        "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "reviewedAt" timestamp
      )
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS "emailTemplateRevision_template_status"
      ON "emailTemplateRevision" ("templateId", "status")
    `);
  })();
  return tableReady;
}

async function renderCodeTemplate(
  templateId: CodeTemplateId,
  name: string,
  userId: string,
  deadline?: string,
) {
  switch (templateId) {
    case "acceptance":
      return render(AcceptanceEmail({ name, deadline }));
    case "rejection":
      return render(RejectionEmail({ name }));
    case "reminder":
      return render(ReminderEmail());
    case "onboarding":
      return render(OnboardingEmail({ name, userId }));
    case "hackathon-prep":
      return render(HackathonPrepEmail({ name, userId }));
    case "rsvp-reminder":
      return render(RSVPReminder({ name, deadline }));
    case "rsvp-confirm":
      return render(RsvpConfirmEmail({ name }));
    case "rsvp-cancel":
      return render(RsvpCancelEmail({ name }));
  }
}

type LiveRow = {
  subject: string;
  html: string;
};

// ponytail: 5s memory cache so a send batch does not query once per recipient. A just-approved template can lag one batch on a warm server. Drop the cache if that lag matters.
const liveCache = new Map<string, { at: number; row: LiveRow | null }>();

function cacheLive(templateId: string, row: LiveRow | null) {
  liveCache.set(templateId, { at: Date.now(), row });
}

function cachedLive(templateId: string) {
  const hit = liveCache.get(templateId);
  if (!hit || Date.now() - hit.at > 5000) return undefined;
  return hit.row;
}

export function clearLiveTemplateCache(templateId: string) {
  liveCache.delete(templateId);
}

async function findByStatus(templateId: string, status: "live" | "pending") {
  await ensureEmailTemplateTable();
  const [row] = await db
    .select()
    .from(emailTemplateRevisions)
    .where(
      and(
        eq(emailTemplateRevisions.templateId, templateId),
        eq(emailTemplateRevisions.status, status),
      ),
    )
    .orderBy(desc(emailTemplateRevisions.createdAt))
    .limit(1);
  return row ?? null;
}

async function deadlinePhraseFor(templateId: string, userId: string) {
  if (templateId !== "acceptance" && templateId !== "rsvp-reminder") return undefined;
  if (!userId || userId === "preview-id" || userId === "{userId}") {
    return rsvpDeadlinePhrase(null);
  }
  const [row] = await db
    .select({ acceptedAt: users.acceptedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rsvpDeadlinePhrase(row?.acceptedAt ?? null);
}

export async function renderEmailTemplate(templateId: string, name: string, userId = "") {
  if (!isCodeTemplate(templateId)) throw new Error(`Unknown template: ${templateId}`);
  const meta = CODE_TEMPLATES.find((template) => template.id === templateId)!;
  const deadline = await deadlinePhraseFor(templateId, userId);
  let live = cachedLive(templateId);
  if (live === undefined) {
    const row = await findByStatus(templateId, "live");
    live = row ? { subject: row.subject, html: row.html } : null;
    cacheLive(templateId, live);
  }
  if (live) {
    return {
      subject: applyEmailTokens(live.subject, name, userId, deadline),
      html: applyEmailTokens(live.html, name, userId, deadline),
    };
  }
  return {
    subject: applyEmailTokens(meta.subject, name, userId, deadline),
    html: await renderCodeTemplate(templateId, name, userId, deadline),
  };
}

export async function editableTemplateSource(templateId: CodeTemplateId, userId: string) {
  const pending = await findByStatus(templateId, "pending");
  if (pending?.proposedById === userId) {
    return { subject: pending.subject, html: pending.html, from: "pending" as const };
  }
  const live = await findByStatus(templateId, "live");
  if (live) return { subject: live.subject, html: live.html, from: "live" as const };
  const meta = CODE_TEMPLATES.find((template) => template.id === templateId)!;
  return {
    subject: meta.subject,
    html: await renderCodeTemplate(templateId, "{name}", "{userId}", rsvpDeadlinePhrase(null)),
    from: "code" as const,
  };
}

export type TemplateListRow = {
  id: CodeTemplateId;
  subject: string;
  live: boolean;
  pending: {
    id: string;
    subject: string;
    html: string;
    proposedById: string;
    proposedByName: string;
    createdAt: string;
  } | null;
};

export async function listTemplateRevisions(): Promise<TemplateListRow[]> {
  await ensureEmailTemplateTable();
  const rows = await db
    .select()
    .from(emailTemplateRevisions)
    .where(inArray(emailTemplateRevisions.status, ["live", "pending"]))
    .orderBy(desc(emailTemplateRevisions.createdAt));

  const authorIds = [...new Set(rows.map((row) => row.proposedById))];
  const authors =
    authorIds.length === 0
      ? []
      : await db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(inArray(users.id, authorIds));
  const authorName = new Map(authors.map((author) => [author.id, author.name || author.email]));

  return CODE_TEMPLATES.map((template) => {
    const live = rows.find((row) => row.templateId === template.id && row.status === "live");
    const pending = rows.find((row) => row.templateId === template.id && row.status === "pending");
    return {
      id: template.id,
      subject: live?.subject ?? template.subject,
      live: Boolean(live),
      pending: pending
        ? {
            id: pending.id,
            subject: pending.subject,
            html: pending.html,
            proposedById: pending.proposedById,
            proposedByName: authorName.get(pending.proposedById) ?? "An admin",
            createdAt: pending.createdAt.toISOString(),
          }
        : null,
    };
  });
}

function cleanDraft(subject: string, html: string) {
  const nextSubject = subject.trim();
  const nextHtml = html.trim();
  if (!nextSubject || nextSubject.length > SUBJECT_MAX) {
    return { error: `Subject has to be 1–${SUBJECT_MAX} characters.` };
  }
  if (!nextHtml || nextHtml.length > HTML_MAX) {
    return { error: `HTML has to be 1–${HTML_MAX.toLocaleString("en-CA")} characters.` };
  }
  return { subject: nextSubject, html: nextHtml };
}

export async function proposeTemplate(input: {
  templateId: string;
  subject: string;
  html: string;
  userId: string;
  userName: string;
}) {
  if (!isCodeTemplate(input.templateId)) return { error: "Unknown template." };
  const draft = cleanDraft(input.subject, input.html);
  if ("error" in draft) return draft;

  const pending = await findByStatus(input.templateId, "pending");
  if (pending && pending.proposedById !== input.userId) {
    return { error: "A change is already waiting for another admin." };
  }

  const saved = pending
    ? (
        await db
          .update(emailTemplateRevisions)
          .set({ subject: draft.subject, html: draft.html })
          .where(eq(emailTemplateRevisions.id, pending.id))
          .returning()
      )[0]
    : (
        await db
          .insert(emailTemplateRevisions)
          .values({
            templateId: input.templateId,
            subject: draft.subject,
            html: draft.html,
            status: "pending",
            proposedById: input.userId,
          })
          .returning()
      )[0];

  await createAuditLog({
    userId: input.userId,
    action: pending ? "update" : "create",
    entityType: "email_template",
    entityId: saved.id,
    newValue: { templateId: input.templateId, status: "pending", subject: draft.subject },
    metadata: {
      description: `${input.userName} submitted the ${input.templateId} email template for approval`,
    },
  });

  return { id: saved.id };
}

export async function reviewTemplate(input: {
  templateId: string;
  action: "approve" | "reject" | "withdraw";
  userId: string;
  userName: string;
}) {
  if (!isCodeTemplate(input.templateId)) return { error: "Unknown template." };
  const pending = await findByStatus(input.templateId, "pending");
  if (!pending) return { error: "Nothing is waiting for approval." };

  if (input.action === "withdraw") {
    if (pending.proposedById !== input.userId) {
      return { error: "Only the admin who submitted this change can withdraw it." };
    }
    await db
      .update(emailTemplateRevisions)
      .set({ status: "withdrawn", reviewedAt: new Date(), reviewedById: input.userId })
      .where(eq(emailTemplateRevisions.id, pending.id));
    await createAuditLog({
      userId: input.userId,
      action: "update",
      entityType: "email_template",
      entityId: pending.id,
      previousValue: { status: "pending" },
      newValue: { status: "withdrawn", templateId: input.templateId },
      metadata: { description: `${input.userName} withdrew the ${input.templateId} template change` },
    });
    return { ok: true as const };
  }

  const blocked = ownReviewBlock(pending.proposedById, input.userId);
  if (blocked) return { error: blocked };

  if (input.action === "reject") {
    await db
      .update(emailTemplateRevisions)
      .set({ status: "rejected", reviewedById: input.userId, reviewedAt: new Date() })
      .where(eq(emailTemplateRevisions.id, pending.id));
    await createAuditLog({
      userId: input.userId,
      action: "update",
      entityType: "email_template",
      entityId: pending.id,
      previousValue: { status: "pending" },
      newValue: { status: "rejected", templateId: input.templateId },
      metadata: { description: `${input.userName} rejected the ${input.templateId} template change` },
    });
    return { ok: true as const };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(emailTemplateRevisions)
      .set({ status: "replaced" })
      .where(
        and(
          eq(emailTemplateRevisions.templateId, input.templateId),
          eq(emailTemplateRevisions.status, "live"),
        ),
      );
    await tx
      .update(emailTemplateRevisions)
      .set({ status: "live", reviewedById: input.userId, reviewedAt: new Date() })
      .where(eq(emailTemplateRevisions.id, pending.id));
  });
  clearLiveTemplateCache(input.templateId);

  await createAuditLog({
    userId: input.userId,
    action: "update",
    entityType: "email_template",
    entityId: pending.id,
    previousValue: { status: "pending" },
    newValue: { status: "live", templateId: input.templateId, subject: pending.subject },
    metadata: { description: `${input.userName} approved the ${input.templateId} email template` },
  });

  return { ok: true as const };
}
