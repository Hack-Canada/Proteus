import { RESULTS_PER_PAGE } from "@/lib/constants";
import { db } from "@/lib/db";
import { rsvp, users } from "@/lib/db/schema";
import { and, asc, count, desc, eq, ilike, inArray } from "drizzle-orm";
import { emailVerifiedWhere } from "@/lib/email-verified";
import { rsvpWindowStatus } from "@/lib/rsvp-window";

export type RsvpListFilters = {
  name?: string;
  dietaryRestrictions?: string;
  tshirtSize?: string;
  emailVerified?: string;
};

export function rsvpWhere(filters?: RsvpListFilters) {
  const conditions = [];

  if (filters?.name) {
    conditions.push(ilike(users.name, `%${filters.name}%`));
  }
  if (filters?.dietaryRestrictions && filters.dietaryRestrictions !== "all") {
    conditions.push(
      ilike(rsvp.dietaryRestrictions, `%${filters.dietaryRestrictions}%`),
    );
  }
  if (filters?.tshirtSize && filters.tshirtSize !== "all") {
    conditions.push(eq(rsvp.tshirtSize, filters.tshirtSize));
  }

  const verified = emailVerifiedWhere(filters?.emailVerified);
  if (verified) conditions.push(verified);

  return conditions.length > 0 ? and(...conditions) : undefined;
}

function rsvpOrder(sort?: string, order?: "asc" | "desc") {
  const dir = order === "asc" ? asc : desc;
  switch (sort) {
    case "name":
      return dir(users.name);
    case "email":
      return dir(users.email);
    case "tshirt":
      return dir(rsvp.tshirtSize);
    case "diet":
      return dir(rsvp.dietaryRestrictions);
    case "emergency":
      return dir(rsvp.emergencyContactName);
    case "phone":
      return dir(rsvp.emergencyContactPhoneNumber);
    case "media":
      return dir(rsvp.mediaConsent);
    case "createdAt":
      return dir(rsvp.createdAt);
    default:
      return desc(rsvp.createdAt);
  }
}

export const getRsvps = async (
  offsetAmt: number,
  filters?: RsvpListFilters,
  sort?: string,
  order?: "asc" | "desc",
) => {
  try {

    return await db
      .select({
        rsvp: rsvp,
        userName: users.name,
        userEmail: users.email,
        applicationStatus: users.applicationStatus,
      })
      .from(rsvp)
      .innerJoin(users, eq(users.id, rsvp.userId))
      .where(rsvpWhere(filters))
      .limit(RESULTS_PER_PAGE)
      .offset(offsetAmt)
      .orderBy(rsvpOrder(sort, order));
  } catch (error) {
    console.log("Error fetching RSVPs", error);
    return [];
  }
};

export const getNumRsvps = async (filters?: RsvpListFilters) => {
  try {
    const [result] = await db
      .select({ count: count() })
      .from(rsvp)
      .innerJoin(users, eq(users.id, rsvp.userId))
      .where(rsvpWhere(filters));

    return result.count;
  } catch (error) {
    console.log("Error fetching number of RSVPs", error);
    return 0;
  }
};

export const getRsvpPipeline = async () => {
  const empty = {
    accepted: 0,
    emailsSent: 0,
    emailNotSent: 0,
    rsvped: 0,
    noResponse: 0,
    stillOpen: 0,
    expiringSoon: 0,
    expired: 0,
    cancelled: 0,
    remindersSent: 0,
  };

  try {
    const [people, rsvpRows] = await Promise.all([
      db
        .select({
          id: users.id,
          status: users.applicationStatus,
          decisionEmailSent: users.decisionEmailSent,
          acceptedAt: users.acceptedAt,
          rsvpReminderSentAt: users.rsvpReminderSentAt,
        })
        .from(users)
        .where(inArray(users.applicationStatus, ["accepted", "cancelled"])),
      db.select({ userId: rsvp.userId }).from(rsvp),
    ]);

    const rsvpedIds = new Set(rsvpRows.map((row) => row.userId));
    const now = new Date();
    const counts = { ...empty, rsvped: rsvpRows.length };

    for (const person of people) {
      if (person.status === "cancelled") {
        counts.cancelled++;
        continue;
      }

      counts.accepted++;
      if (person.decisionEmailSent === true) counts.emailsSent++;
      else counts.emailNotSent++;
      if (person.rsvpReminderSentAt) counts.remindersSent++;
      if (rsvpedIds.has(person.id)) continue;

      counts.noResponse++;
      if (!person.acceptedAt) continue;
      const window = rsvpWindowStatus(person.acceptedAt, now);
      if (window === "expired") counts.expired++;
      else if (window === "soon") counts.expiringSoon++;
      else counts.stillOpen++;
    }

    return counts;
  } catch (error) {
    console.log("Error fetching RSVP pipeline", error);
    return empty;
  }
};

export const getRsvpStats = async () => {
  try {
    const [total] = await db.select({ count: count() }).from(rsvp);

    const tshirtSizes = await db
      .select({
        size: rsvp.tshirtSize,
        count: count(),
      })
      .from(rsvp)
      .groupBy(rsvp.tshirtSize);

    const dietaryCounts = await db
      .select({
        diet: rsvp.dietaryRestrictions,
        count: count(),
      })
      .from(rsvp)
      .groupBy(rsvp.dietaryRestrictions);

    return {
      total: total.count,
      tshirtSizes,
      dietaryCounts,
    };
  } catch (error) {
    console.log("Error fetching RSVP stats", error);
    return { total: 0, tshirtSizes: [], dietaryCounts: [] };
  }
};
