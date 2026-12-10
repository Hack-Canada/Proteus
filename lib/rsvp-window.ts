export const RSVP_WINDOW_DAYS = 7;

const TORONTO = "America/Toronto";

function torontoDayIndex(date: Date) {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: TORONTO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const [year, month, day] = formatted.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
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
  if (!acceptedAt) return "within 7 days of the day you were accepted";
  return `by ${formatRsvpDeadline(acceptedAt)}, 7 days from the day you were accepted`;
}

function selfCheck() {
  const accepted = new Date("2026-12-09T20:00:00.000Z");
  const phrase = rsvpDeadlinePhrase(accepted);
  if (!phrase.includes("December 16")) throw new Error("rsvp email deadline");
  if (rsvpDeadlinePhrase(null) !== "within 7 days of the day you were accepted") {
    throw new Error("rsvp email fallback");
  }
}

selfCheck();
