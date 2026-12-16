import { RESULTS_PER_PAGE } from "@/lib/constants";
import { db } from "@/lib/db";
import { rsvp, users } from "@/lib/db/schema";
import { and, asc, count, desc, eq, ilike, sql } from "drizzle-orm";
import { emailVerifiedWhere } from "@/lib/email-verified";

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
