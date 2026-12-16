import { getCurrentUser } from "@/auth";
import { ApiResponse } from "@/types/api";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { hackerApplications, users } from "@/lib/db/schema";
import { db } from "@/lib/db";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { canSendEmail } from "@/lib/email-switch";
import { sendAcceptanceEmail, sendRejectionEmail } from "@/lib/ses";
import { createAuditLog } from "@/lib/db/queries/audit-log";
import { isAdmin } from "@/lib/utils";
import {
  completeBulkDecisionSessionIfExists,
  finalizeBulkDecisionCampaign,
  getOrCreateBulkDecisionCampaign,
  logBulkDecisionRecipient,
} from "@/lib/bulk-decision-campaign";

const bulkUpdateSchema = z.object({
  userIds: z.array(z.string()).min(1).max(100),
  status: z.enum(["accepted", "rejected", "waitlisted"]),
  decisionSessionId: z.string().uuid().optional(),
  decisionOrigin: z.enum(["criteria", "selection", "team"]).optional(),
  criteriaSummary: z.string().max(500).optional(),
  sessionComplete: z.boolean().optional(),
  allowRejected: z.boolean().optional(),
});

export async function POST(
  req: NextRequest,
): Promise<NextResponse<ApiResponse>> {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser?.id || !isAdmin(currentUser.role)) {
      return NextResponse.json({
        success: false,
        message: "You do not have permission to perform this action.",
      });
    }

    const body = await req.json();
    const validatedFields = bulkUpdateSchema.safeParse(body);

    if (!validatedFields.success) {
      return NextResponse.json({
        success: false,
        message: "Invalid data provided.",
      });
    }

    const {
      userIds,
      status,
      decisionSessionId,
      decisionOrigin,
      criteriaSummary,
      allowRejected,
    } = validatedFields.data;
    const sessionComplete = validatedFields.data.sessionComplete !== false;

    const statusEligible = or(
      inArray(users.applicationStatus, ["pending", "waitlisted"]),
      and(
        inArray(users.applicationStatus, ["accepted", "rejected"]),
        or(eq(users.decisionEmailSent, false), isNull(users.decisionEmailSent)),
      ),
      ...(allowRejected ? [eq(users.applicationStatus, "rejected")] : []),
    );
    const eligibleUsers = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        applicationStatus: users.applicationStatus,
      })
      .from(users)
      .where(and(inArray(users.id, userIds), statusEligible));

    if (eligibleUsers.length === 0) {
      if (
        decisionSessionId &&
        sessionComplete &&
        (status === "accepted" || status === "rejected")
      ) {
        await completeBulkDecisionSessionIfExists(decisionSessionId);
      }
      return NextResponse.json({
        success: false,
        message: "No eligible users found for status update.",
      });
    }

    const eligibleIds = eligibleUsers.map((u) => u.id);
    let successCount = 0;
    let failCount = 0;

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          applicationStatus: status,
          acceptedAt: status === "accepted" ? new Date() : null,
          decisionEmailSent: status === "accepted" || status === "rejected" ? false : null,
        })
        .where(inArray(users.id, eligibleIds));

      await tx
        .update(hackerApplications)
        .set({ internalResult: status })
        .where(inArray(hackerApplications.userId, eligibleIds));

      await createAuditLog(
        {
          userId: currentUser.id || "unknown",
          action: "update",
          entityType: "bulk-status-update",
          entityId: eligibleIds.join(","),
          previousValue: { count: eligibleIds.length },
          newValue: { applicationStatus: status },
          metadata: {
            description: `Bulk ${status} ${eligibleIds.length} applications`,
            updatedBy: currentUser.email,
          },
        },
        tx,
      );
    });

    const wantsEmail = status === "accepted" || status === "rejected";
    const emailGate = wantsEmail ? await canSendEmail() : null;

    let campaignId: string | undefined;
    if (wantsEmail && emailGate?.ok) {
      if (decisionSessionId && decisionOrigin) {
        campaignId = await getOrCreateBulkDecisionCampaign({
          sessionId: decisionSessionId,
          origin: decisionOrigin,
          status,
          criteriaSummary,
          actorId: currentUser.id,
        });
      }
      for (const user of eligibleUsers) {
        try {
          const response =
            status === "accepted"
              ? await sendAcceptanceEmail(user.name.split(" ")[0], user.email, user.id)
              : await sendRejectionEmail(user.name.split(" ")[0], user.email);
          if (response.error) {
            failCount++;
            if (campaignId) {
              await logBulkDecisionRecipient({
                campaignId,
                user,
                ok: false,
                error: response.error,
              }).catch((logError) => {
                console.error("Failed to log bulk decision email:", logError);
              });
            }
            continue;
          }
          await db
            .update(users)
            .set({ decisionEmailSent: true })
            .where(eq(users.id, user.id));
          successCount++;
          if (campaignId) {
            await logBulkDecisionRecipient({ campaignId, user, ok: true }).catch(
              (logError) => {
                console.error("Failed to log bulk decision email:", logError);
              },
            );
          }
        } catch (error) {
          failCount++;
          if (campaignId) {
            await logBulkDecisionRecipient({
              campaignId,
              user,
              ok: false,
              error: error instanceof Error ? error.message : "Email could not be sent.",
            }).catch((logError) => {
              console.error("Failed to log bulk decision email:", logError);
            });
          }
        }
      }
      if (campaignId) {
        await finalizeBulkDecisionCampaign({
          campaignId,
          sentDelta: successCount,
          failedDelta: failCount,
          sessionComplete,
        });
      }
    } else {
      successCount = eligibleUsers.length;
    }

    return NextResponse.json({
      success: true,
      message: `Bulk update complete. ${successCount} updated successfully${failCount > 0 ? `, ${failCount} email(s) failed` : ""}.${
        wantsEmail && !emailGate?.ok
          ? " No emails were sent, so these statuses can still be changed. Turn the email switch on and set the status again to send them."
          : ""
      }`,
      data: { successCount, failCount, total: eligibleUsers.length, campaignId },
    });
  } catch (error) {
    console.error("Error in bulk status update:", error);
    return NextResponse.json({
      success: false,
      message: "Failed to perform bulk update.",
      error: error instanceof Error ? error.message : "Unknown error occurred",
    });
  }
}
