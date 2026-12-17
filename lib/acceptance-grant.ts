const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const GRANT_EMAIL_LIMIT = 200;

export type GrantReason = "referral" | "ctf";

export function normalizeGrantEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isGrantReason(value: string): value is GrantReason {
  return value === "referral" || value === "ctf";
}

/** A grant lets them in unless they are already accepted. */
export function grantShouldOverwrite(status: string) {
  return status !== "accepted";
}

export function parseGrantEmails(raw: string) {
  const seen = new Set<string>();
  const emails: string[] = [];
  const invalid: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const email = normalizeGrantEmail(trimmed);
    if (!EMAIL.test(email)) {
      invalid.push(trimmed);
      continue;
    }
    if (seen.has(email)) continue;
    seen.add(email);
    emails.push(email);
  }
  return { emails, invalid };
}

function selfCheck() {
  if (normalizeGrantEmail("  Ada@Hack.CA ") !== "ada@hack.ca") {
    throw new Error("grant email normalize");
  }
  if (!grantShouldOverwrite("rejected")) throw new Error("grant overwrites rejected");
  if (!grantShouldOverwrite("waitlisted")) throw new Error("grant overwrites waitlisted");
  if (!grantShouldOverwrite("cancelled")) throw new Error("grant overwrites cancelled");
  if (!grantShouldOverwrite("not_applied")) throw new Error("grant overwrites not applied");
  if (!grantShouldOverwrite("pending")) throw new Error("grant overwrites pending");
  if (grantShouldOverwrite("accepted")) throw new Error("grant leaves accepted");
  const parsed = parseGrantEmails("Ada@Hack.ca, nope, ada@hack.ca\nbob@x.co");
  if (
    parsed.invalid.length !== 1 ||
    parsed.emails.length !== 2 ||
    parsed.emails[0] !== "ada@hack.ca" ||
    parsed.emails[1] !== "bob@x.co"
  ) {
    throw new Error("grant email parse");
  }
}

selfCheck();
