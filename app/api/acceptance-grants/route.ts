import { getCurrentUser } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { applyAcceptanceGrants } from "@/lib/apply-acceptance-grants";
import { isGrantReason } from "@/lib/acceptance-grant";
import { isAdmin } from "@/lib/utils";
import { ApiResponse } from "@/types/api";

const bodySchema = z.object({
  emails: z.string().min(1).max(20_000),
  reason: z.string(),
});

export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser?.id || !isAdmin(currentUser.role)) {
      return NextResponse.json({
        success: false,
        message: "You do not have permission to perform this action.",
      });
    }

    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success || !isGrantReason(parsed.data.reason)) {
      return NextResponse.json({
        success: false,
        message: "Paste emails and choose Referral or CTF.",
      });
    }

    const result = await applyAcceptanceGrants(parsed.data.emails, parsed.data.reason, {
      id: currentUser.id,
      name: currentUser.name || currentUser.email || "Admin",
      email: currentUser.email || "",
    });

    if (
      result.accepted.length === 0 &&
      result.alreadyAccepted.length === 0 &&
      result.noAccount.length === 0
    ) {
      return NextResponse.json({
        success: false,
        message: "No valid emails to grant.",
        data: result,
      });
    }

    return NextResponse.json({
      success: true,
      message: `Accepted ${result.accepted.length}. ${result.noAccount.length} still need an account.`,
      data: result,
    });
  } catch (error) {
    console.error("Error granting acceptance:", error);
    return NextResponse.json({
      success: false,
      message: error instanceof Error ? error.message : "Failed to grant acceptance.",
    });
  }
}
