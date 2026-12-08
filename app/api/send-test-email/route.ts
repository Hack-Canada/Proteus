import { getCurrentUser } from "@/auth";
import { ApiResponse } from "@/types/api";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/utils";
import { sendEmail } from "@/lib/ses";
import { renderEmailTemplate } from "@/lib/emails/stored-templates";
import { applyEmailTokens } from "@/lib/emails/template-tokens";
import { hackathonYear } from "@/config/site";

const sendTestEmailSchema = z.object({
  template: z.enum([
    "acceptance",
    "rejection",
    "reminder",
    "onboarding",
    "hackathon-prep",
    "rsvp-reminder",
    "rsvp-confirm",
    "rsvp-cancel",
    "custom",
  ]),
  recipientEmail: z.string().email(),
  name: z.string().optional().default("Alex Johnson"),
  userId: z.string().optional().default("preview-id"),
  customHtml: z.string().optional(),
  subject: z.string().optional(),
});

const PROD_SUBJECTS: Record<string, string> = {
  acceptance:
    "[ACTION REQUIRED] Congratulations, you have been accepted to Hack Canada",
  rejection: "Thank You for Your Application to Hack Canada",
  reminder:
    "We Noticed You Haven't Applied Yet – Don't Miss Out on Hack Canada!",
  onboarding: `Important Links and Information for Hack Canada ${hackathonYear}`,
  "hackathon-prep": "🚀 Hack Canada Event Details and Check-in Information",
  "rsvp-reminder":
    "🚨 Urgent: Final RSVP Reminder - Please Respond by Tonight for Hack Canada",
  "rsvp-confirm": "You're confirmed for Hack Canada",
  "rsvp-cancel": "Your Hack Canada RSVP is cancelled",
};

const renderTemplate = async (
  template: string,
  name: string,
  userId: string,
  customHtml?: string,
): Promise<string> => {
  if (template === "custom" && customHtml) {
    return applyEmailTokens(customHtml, name, userId);
  }

  return (await renderEmailTemplate(template, name, userId)).html;
};

export async function POST(
  req: NextRequest,
): Promise<NextResponse<ApiResponse>> {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { success: false, message: "Not found." },
      { status: 404 },
    );
  }

  try {
    const currentUser = await getCurrentUser();

    if (!currentUser?.id || !isAdmin(currentUser.role)) {
      return NextResponse.json({
        success: false,
        message: "You do not have permission to perform this action.",
      });
    }

    const body = await req.json();
    const validatedFields = sendTestEmailSchema.safeParse(body);

    if (!validatedFields.success) {
      return NextResponse.json({
        success: false,
        message: "Invalid data provided.",
      });
    }

    const { template, recipientEmail, name, userId, customHtml, subject: customSubject } = validatedFields.data;

    let subject: string;
    let htmlBody: string;
    if (template === "custom") {
      if (!customSubject) {
        return NextResponse.json({
          success: false,
          message: "Subject is required for custom emails.",
        });
      }
      subject = applyEmailTokens(customSubject, name, userId);
      htmlBody = await renderTemplate(template, name, userId, customHtml);
    } else {
      const rendered = await renderEmailTemplate(template, name, userId);
      subject = rendered.subject || PROD_SUBJECTS[template];
      htmlBody = rendered.html;
      if (!subject) {
        return NextResponse.json({
          success: false,
          message: "Invalid template.",
        });
      }
    }
    const result = await sendEmail(recipientEmail, subject, htmlBody);

    if ("error" in result) {
      return NextResponse.json({
        success: false,
        message: result.error ?? "Failed to send email.",
      });
    }

    return NextResponse.json({
      success: true,
      message: `Test email (${template}) sent to ${recipientEmail}.`,
    });
  } catch (error) {
    console.error("Error sending test email:", error);
    return NextResponse.json({
      success: false,
      message: "Failed to send test email.",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}
