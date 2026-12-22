export const RSVP_WINDOW_DAYS = 10;

const TORONTO = "America/Toronto";

export function torontoDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TORONTO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function torontoDayIndex(date: Date) {
  const [year, month, day] = torontoDate(date).split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/** Days left in the RSVP window. RSVP_WINDOW_DAYS on the Toronto day they were accepted, 0 on the deadline day. */
export function rsvpDaysLeft(acceptedAt: Date, now = new Date()) {
  return torontoDayIndex(acceptedAt) + RSVP_WINDOW_DAYS - torontoDayIndex(now);
}

/** Reminder emails start when 2 days remain, so that is also the "coming days" window. */
export const RSVP_SOON_DAYS = 2;

export function rsvpWindowStatus(acceptedAt: Date, now = new Date()) {
  const left = rsvpDaysLeft(acceptedAt, now);
  if (left < 0) return "expired" as const;
  if (left <= RSVP_SOON_DAYS) return "soon" as const;
  return "open" as const;
}

/** First acceptance email starts the clock. A later resend does not. */
export function rsvpClockOnAcceptanceSend(input: {
  decisionEmailSent: boolean | null;
  hasRsvp: boolean;
  now?: Date;
}) {
  if (input.hasRsvp || input.decisionEmailSent === true) return null;
  return input.now ?? new Date();
}

/** First send is the morning with 2 days left. Later mornings catch anyone a run did not finish. */
export function rsvpReminderDue(
  acceptedAt: Date,
  reminderSentAt: Date | null,
  now = new Date(),
) {
  const left = rsvpDaysLeft(acceptedAt, now);
  if (left < 0 || left > 2) return false;
  if (reminderSentAt && reminderSentAt >= acceptedAt) return false;
  return true;
}

/** Last Toronto day the daily reminder schedule may send. */
export const RSVP_REMINDER_LAST_DAY = "2026-12-31";

export function rsvpReminderScheduleOpen(now = new Date()) {
  return torontoDate(now) <= RSVP_REMINDER_LAST_DAY;
}

export function formatRsvpDeadline(acceptedAt: Date) {
  const deadline = new Date(
    (torontoDayIndex(acceptedAt) + RSVP_WINDOW_DAYS) * 86_400_000,
  );
  return deadline.toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/** Phrase that follows the word "RSVP" in email copy. */
export function rsvpDeadlinePhrase(acceptedAt: Date | null) {
  if (!acceptedAt) return `within ${RSVP_WINDOW_DAYS} days of the day you were accepted`;
  return `by ${formatRsvpDeadline(acceptedAt)}, ${RSVP_WINDOW_DAYS} days from the day you were accepted`;
}

function selfCheck() {
  const accepted = new Date("2026-12-09T20:00:00.000Z");
  const phrase = rsvpDeadlinePhrase(accepted);
  if (!phrase.includes("December 19")) throw new Error("rsvp email deadline");
  if (rsvpDeadlinePhrase(null) !== "within 10 days of the day you were accepted") {
    throw new Error("rsvp email fallback");
  }
  const twoDaysLeft = new Date("2026-12-17T17:00:00.000Z");
  if (rsvpDaysLeft(accepted, twoDaysLeft) !== 2) throw new Error("rsvp reminder day");
  if (rsvpWindowStatus(accepted, twoDaysLeft) !== "soon") throw new Error("rsvp soon");
  if (rsvpWindowStatus(accepted, new Date("2026-12-19T17:00:00.000Z")) !== "soon") {
    throw new Error("rsvp due today");
  }
  if (rsvpWindowStatus(accepted, new Date("2026-12-16T17:00:00.000Z")) !== "open") {
    throw new Error("rsvp still open");
  }
  if (rsvpWindowStatus(accepted, new Date("2026-12-20T17:00:00.000Z")) !== "expired") {
    throw new Error("rsvp expired");
  }
  if (!rsvpReminderDue(accepted, null, twoDaysLeft)) throw new Error("rsvp reminder due");
  if (rsvpReminderDue(accepted, twoDaysLeft, twoDaysLeft)) {
    throw new Error("rsvp reminder already sent");
  }
  if (!rsvpReminderDue(accepted, null, new Date("2026-12-19T17:00:00.000Z"))) {
    throw new Error("rsvp reminder catch-up");
  }
  if (rsvpReminderDue(accepted, null, new Date("2026-12-16T17:00:00.000Z"))) {
    throw new Error("rsvp reminder too early");
  }
  if (rsvpReminderDue(accepted, null, new Date("2026-12-20T17:00:00.000Z"))) {
    throw new Error("rsvp reminder after deadline");
  }
  if (!rsvpReminderScheduleOpen(new Date("2027-01-01T04:00:00.000Z"))) {
    throw new Error("rsvp reminder closed on Dec 31");
  }
  if (rsvpReminderScheduleOpen(new Date("2027-01-01T05:30:00.000Z"))) {
    throw new Error("rsvp reminder open after Dec 31");
  }
  const clockNow = new Date("2026-12-11T17:00:00.000Z");
  const started = rsvpClockOnAcceptanceSend({
    decisionEmailSent: false,
    hasRsvp: false,
    now: clockNow,
  });
  if (started?.getTime() !== clockNow.getTime()) {
    throw new Error("rsvp clock starts on first email");
  }
  if (
    rsvpClockOnAcceptanceSend({
      decisionEmailSent: true,
      hasRsvp: false,
      now: clockNow,
    })
  ) {
    throw new Error("rsvp clock stays on resend");
  }
  if (
    rsvpClockOnAcceptanceSend({
      decisionEmailSent: null,
      hasRsvp: true,
      now: clockNow,
    })
  ) {
    throw new Error("rsvp clock stays after rsvp");
  }
}

selfCheck();
