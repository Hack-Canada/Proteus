import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const TORONTO = "America/Toronto";

/** Postgres `timestamp` has no zone. The database session is GMT, so a zone-less value is UTC. */
function asInstant(value: string | Date): Date {
  if (value instanceof Date) return value;
  const text = value.trim();
  if (
    /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text) &&
    !/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(text)
  ) {
    return new Date(`${text.replace(" ", "T")}Z`);
  }
  return new Date(text);
}

export function formatDate(value: string | Date): string {
  const date = asInstant(value);

  const timePart = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "numeric",
    hour12: true,
    timeZone: TORONTO,
  });
  const datePart = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: TORONTO,
  });

  return `${timePart} | ${datePart}`;
}

function selfCheck() {
  const shown = formatDate("2026-12-10T20:38:07.583Z");
  if (shown !== "3:38 PM | Dec 10, 2026") throw new Error(shown);
  if (formatDate("2026-12-10 20:38:07.583") !== shown) {
    throw new Error("zone-less timestamp was not read as UTC");
  }
}

selfCheck();

export function formatApplicationStatus(status: ApplicationStatus) {
  switch (status) {
    case "not_applied":
      return "Not Applied";
    case "pending":
      return "Pending";
    case "accepted":
      return "Accepted";
    case "rejected":
      return "Rejected";
    case "waitlisted":
      return "Waitlisted";
    case "cancelled":
      return "Cancelled";
    default:
      return "Not Applied";
  }
}

export const getResumeUrl = (key: string) => {
  return `https://${process.env.NEXT_PUBLIC_AWS_S3_BUCKET_NAME}.s3.amazonaws.com/${key}`;
};

export const isAdmin = (role: string): boolean => {
  return role === "admin";
};

export const isReviewer = (role: string): boolean => {
  return role === "organizer" || role === "admin";
};
