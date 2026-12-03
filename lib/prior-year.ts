import { inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { priorYear } from "@/lib/db/schema";

export type PriorYearTone =
  | "checked-in"
  | "rsvp-no-show"
  | "accepted"
  | "cancelled"
  | "applied";

export type PriorYearMarkInfo = {
  label: string;
  tone: PriorYearTone;
};

export type PriorYearRecord = {
  status: string;
  rsvped: boolean;
  checkedIn: boolean;
};

export function normalizeEmail(email: string | null | undefined) {
  const value = email?.trim().toLowerCase();
  return value || null;
}

export function priorYearLabel(
  row: PriorYearRecord | null | undefined,
): PriorYearMarkInfo | null {
  if (!row) return null;
  if (row.checkedIn) {
    return { label: "Last year · Accepted, checked in", tone: "checked-in" };
  }
  if (row.status === "cancelled") {
    return {
      label: "Last year · Accepted, RSVP'd, then cancelled",
      tone: "cancelled",
    };
  }
  if (row.status === "accepted" && row.rsvped) {
    return {
      label: "Last year · Accepted, RSVP'd, did not check in",
      tone: "rsvp-no-show",
    };
  }
  if (row.status === "accepted") {
    return { label: "Last year · Accepted, did not RSVP", tone: "accepted" };
  }
  if (row.status === "pending" || row.status === "waitlisted") {
    return { label: "Last year · Applied, not accepted", tone: "applied" };
  }
  return null;
}

export function assertPriorYearLabels() {
  const expect = (row: PriorYearRecord | null, label: string | null) => {
    const got = priorYearLabel(row)?.label ?? null;
    if (got !== label) {
      throw new Error(`prior year label: expected ${label}, got ${got}`);
    }
  };
  expect(
    { status: "accepted", rsvped: true, checkedIn: true },
    "Last year · Accepted, checked in",
  );
  expect(
    { status: "accepted", rsvped: true, checkedIn: false },
    "Last year · Accepted, RSVP'd, did not check in",
  );
  expect(
    { status: "accepted", rsvped: false, checkedIn: false },
    "Last year · Accepted, did not RSVP",
  );
  expect(
    { status: "cancelled", rsvped: true, checkedIn: false },
    "Last year · Accepted, RSVP'd, then cancelled",
  );
  expect(
    { status: "pending", rsvped: false, checkedIn: false },
    "Last year · Applied, not accepted",
  );
  expect(
    { status: "waitlisted", rsvped: false, checkedIn: false },
    "Last year · Applied, not accepted",
  );
  expect(null, null);
}

export async function priorYearByEmails(
  emails: Array<string | null | undefined>,
) {
  const keys = [
    ...new Set(
      emails
        .map(normalizeEmail)
        .filter((email): email is string => email !== null),
    ),
  ];
  const found = new Map<string, PriorYearRecord>();
  if (keys.length === 0) return found;

  const rows = await db
    .select({
      email: priorYear.email,
      status: priorYear.status,
      rsvped: priorYear.rsvped,
      checkedIn: priorYear.checkedIn,
    })
    .from(priorYear)
    .where(inArray(priorYear.email, keys));

  for (const row of rows) {
    found.set(row.email, {
      status: row.status,
      rsvped: row.rsvped,
      checkedIn: row.checkedIn,
    });
  }
  return found;
}

export function priorMarkFor(
  map: Map<string, PriorYearRecord> | null,
  email: string | null | undefined,
) {
  const key = normalizeEmail(email);
  return priorYearLabel(key && map ? map.get(key) : null);
}
