import { getCurrentUser } from "@/auth";
import {
  listTemplateRevisions,
  proposeTemplate,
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

export async function GET() {
  const user = await adminUser();
  if (!user) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const data = await listTemplateRevisions();
  return NextResponse.json({ success: true, message: "Templates", data });
}

export async function POST(req: NextRequest) {
  const user = await adminUser();
  if (!user) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const result = await proposeTemplate({
    templateId: String(body?.templateId ?? ""),
    subject: String(body?.subject ?? ""),
    html: String(body?.html ?? ""),
    userId: user.id,
    userName: user.name,
  });

  if ("error" in result) {
    return NextResponse.json({ success: false, message: result.error }, { status: 400 });
  }

  return NextResponse.json({
    success: true,
    message: "Submitted. Another admin has to approve it before it is used.",
    data: result,
  });
}
