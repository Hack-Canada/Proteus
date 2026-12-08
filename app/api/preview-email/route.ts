import { getCurrentUser } from "@/auth";
import { renderEmailTemplate } from "@/lib/emails/stored-templates";
import { applyEmailTokens } from "@/lib/emails/template-tokens";
import { isAdmin } from "@/lib/utils";
import { NextRequest, NextResponse } from "next/server";

const VALID_TEMPLATES = [
  "acceptance",
  "rejection",
  "reminder",
  "onboarding",
  "hackathon-prep",
  "rsvp-reminder",
  "rsvp-confirm",
  "rsvp-cancel",
  "custom",
] as const;

type TemplateId = (typeof VALID_TEMPLATES)[number];

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data?: T;
};

export async function GET(
  req: NextRequest,
): Promise<NextResponse<ApiResponse<string> | string>> {
  const currentUser = await getCurrentUser();

  if (!currentUser?.id || !isAdmin(currentUser.role)) {
    return NextResponse.json(
      { success: false, message: "Unauthorized" },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(req.url);
  const template = searchParams.get("template") as TemplateId | null;
  const name = searchParams.get("name") || "Alex Johnson";
  const userId = searchParams.get("userId") || "preview-id";
  const customHtml = searchParams.get("customHtml");

  if (!template || !VALID_TEMPLATES.includes(template)) {
    return NextResponse.json(
      { success: false, message: "Invalid template" },
      { status: 400 },
    );
  }

  let html: string;

  if (template === "custom") {
    if (!customHtml) {
      return NextResponse.json(
        { success: false, message: "Custom HTML content is required for custom template" },
        { status: 400 },
      );
    }
    html = applyEmailTokens(customHtml, name, userId);
  } else {
    html = (await renderEmailTemplate(template, name, userId)).html;
  }

  return NextResponse.json({
    success: true,
    message: "Preview generated",
    data: html,
  });
}
