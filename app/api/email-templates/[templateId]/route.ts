import { getCurrentUser } from "@/auth";
import {
  editableTemplateSource,
  isCodeTemplate,
  reviewTemplate,
} from "@/lib/emails/stored-templates";
import { isAdmin } from "@/lib/utils";
import { NextRequest, NextResponse } from "next/server";

async function adminUser() {
  const user = await getCurrentUser();
  if (!user?.id || !isAdmin(user.role)) return null;
  return {
    id: user.id,
    name: user.name || user.email || "Admin",
  };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ templateId: string }> },
) {
  const user = await adminUser();
  if (!user) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const { templateId } = await params;
  if (!templateId || !isCodeTemplate(templateId)) {
    return NextResponse.json({ success: false, message: "Unknown template" }, { status: 404 });
  }

  const data = await editableTemplateSource(templateId, user.id);
  return NextResponse.json({ success: true, message: "Template source", data });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ templateId: string }> },
) {
  const user = await adminUser();
  if (!user) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const { templateId } = await params;
  if (!templateId) {
    return NextResponse.json({ success: false, message: "Unknown template" }, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  const action = body?.action;
  if (action !== "approve" && action !== "reject" && action !== "withdraw") {
    return NextResponse.json({ success: false, message: "Unknown action" }, { status: 400 });
  }

  const result = await reviewTemplate({
    templateId,
    action,
    userId: user.id,
    userName: user.name,
  });

  if ("error" in result) {
    return NextResponse.json({ success: false, message: result.error }, { status: 400 });
  }

  const message =
    action === "approve"
      ? "Approved. New sends use this template."
      : action === "reject"
        ? "Change rejected."
        : "Change withdrawn.";

  return NextResponse.json({ success: true, message });
}
