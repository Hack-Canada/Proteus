"use server";

import RejectionEmail from "@/components/Emails/RejectionEmail";
import { SES } from "@aws-sdk/client-ses";
import { render } from "@react-email/render";
import { emailsEnvEnabled } from "@/lib/email-gate";
import { canSendEmail } from "@/lib/email-switch";
import { renderEmailTemplate } from "@/lib/emails/stored-templates";

const ses = emailsEnvEnabled()
  ? new SES({
      region: process.env.AWS_SES_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    })
  : null;

type SesParams = Parameters<SES["sendEmail"]>[0];

async function deliver(params: SesParams) {
  const gate = await canSendEmail();
  if (!gate.ok || !ses) {
    const error = gate.ok
      ? "Emails are off. Set EMAILS_ENABLED=true in the environment. Without that, this portal cannot send email."
      : gate.error;
    console.error(error);
    return { error };
  }

  try {
    await ses.sendEmail(params);
    return { success: true as const };
  } catch (error) {
    console.error("Error sending email with SES: ", error);
    return { error: "Something went wrong. Email could not be sent." };
  }
}

export const sendEmail = async (to: string, subject: string, body: string) => {
  const params = {
    Source: `Hack Canada <${process.env.AWS_SES_NO_REPLY_EMAIL!}>`,
    Destination: {
      ToAddresses: [to],
    },
    Message: {
      Body: {
        Html: {
          Charset: "UTF-8",
          Data: body,
        },
        Text: {
          Charset: "UTF-8",
          Data: body.replace(/<[^>]+>/g, ""),
        },
      },
      Subject: {
        Charset: "UTF-8",
        Data: subject,
      },
    },
  };

  const result = await deliver(params);
  if ("success" in result) console.log("Email sent successfully to " + to);
  return result;
};

export const sendApplicationEmail = async (
  recipientName: string,
  recipientEmail: string,
  status: "accepted" | "rejected",
) => {
  let emailTemplate;
  if (status === "accepted") {
    emailTemplate = await render(RejectionEmail({ name: recipientName }));
  } else {
    emailTemplate = await render(RejectionEmail({ name: recipientName }));
  }

  const emailSubject = "We've assessed your application - Hack Canada";

  const result = await sendEmail(recipientEmail, emailSubject, emailTemplate);

  return result;
};

export const sendAcceptanceEmail = async (
  recipientName: string,
  recipientEmail: string,
  userId = "",
) => {
  const rendered = await renderEmailTemplate("acceptance", recipientName, userId);
  const result = await sendEmail(recipientEmail, rendered.subject, rendered.html);
  return result;
};

export const sendRejectionEmail = async (
  recipientName: string,
  recipientEmail: string,
) => {
  const email = await renderEmailTemplate("rejection", recipientName);
  const result = await sendEmail(recipientEmail, email.subject, email.html);
  return result;
};

export const sendRSVPReminderEmail = async (name: string, email: string, userId = "") => {
  const rendered = await renderEmailTemplate("rsvp-reminder", name, userId);
  const result = await sendEmail(email, rendered.subject, rendered.html);
  return result;
};

export const sendReminderEmail = async (emails: string[]) => {
  const rendered = await renderEmailTemplate("reminder", "");
  const emailTemplate = rendered.html;

  const params = {
    Source: `<${process.env.AWS_SES_EMAIL_SOURCE!}>`,
    Destination: {
      BccAddresses: emails,
    },
    Message: {
      Body: {
        Html: {
          Charset: "UTF-8",
          Data: emailTemplate,
        },
        Text: {
          Charset: "UTF-8",
          Data: emailTemplate.replace(/<[^>]+>/g, ""),
        },
      },
      Subject: {
        Charset: "UTF-8",
        Data: rendered.subject,
      },
    },
  };

  const result = await deliver(params);
  if (result.error) console.error(result.error);
};

export const sendHackathonPrepEmail = async (
  recipientEmail: string,
  recipientName: string,
  userId: string,
) => {
  const rendered = await renderEmailTemplate("hackathon-prep", recipientName, userId);
  const result = await sendEmail(recipientEmail, rendered.subject, rendered.html);
  return result;
};

export const sendOnboardingEmail = async (
  hackers: { email: string; name: string | null; userId: string }[],
) => {
  for (const hacker of hackers) {
    try {
      const rendered = await renderEmailTemplate(
        "onboarding",
        hacker.name || "Hacker",
        hacker.userId,
      );
      const emailTemplate = rendered.html;

      const params = {
        Source: `<${process.env.AWS_SES_EMAIL_SOURCE!}>`,
        Destination: {
          ToAddresses: [hacker.email],
        },
        Message: {
          Body: {
            Html: {
              Charset: "UTF-8",
              Data: emailTemplate,
            },
            Text: {
              Charset: "UTF-8",
              Data: emailTemplate.replace(/<[^>]+>/g, ""),
            },
          },
          Subject: {
            Charset: "UTF-8",
            Data: rendered.subject,
          },
        },
      };

      const result = await deliver(params);
      if (result.error) throw new Error(result.error);
      console.log(`Onboarding email sent to ${hacker.email}`);
      // Add a delay between emails to respect SES rate limits
      await new Promise((resolve) => setTimeout(resolve, 200));
    } catch (error) {
      console.error(`Failed to send email to ${hacker.email}:`, error);
    }
  }
};
