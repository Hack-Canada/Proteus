import { RESULTS_PER_PAGE } from "@/lib/constants";
import { db } from "@/lib/db";
import { checkIns, users } from "@/lib/db/schema";
import { and, asc, count, desc, eq, ilike } from "drizzle-orm";
import { emailVerifiedWhere } from "@/lib/email-verified";

export type CheckInListFilters = {
  name?: string;
  eventName?: string;
  emailVerified?: string;
};

function checkInWhere(filters?: CheckInListFilters) {
  const conditions = [];

  if (filters?.name) {
    conditions.push(ilike(users.name, `%${filters.name}%`));
  }
  if (filters?.eventName && filters.eventName !== "all") {
    conditions.push(eq(checkIns.eventName, filters.eventName));
  }

  const verified = emailVerifiedWhere(filters?.emailVerified);
  if (verified) conditions.push(verified);

  return conditions.length > 0 ? and(...conditions) : undefined;
}

function checkInOrder(sort?: string, order?: "asc" | "desc") {
  const dir = order === "asc" ? asc : desc;
  switch (sort) {
    case "name":
      return dir(users.name);
    case "email":
      return dir(users.email);
    case "role":
      return dir(users.role);
    case "event":
      return dir(checkIns.eventName);
    case "createdAt":
      return dir(checkIns.createdAt);
    default:
      return desc(checkIns.createdAt);
  }
}

export const getCheckIns = async (
  offsetAmt: number,
  filters?: CheckInListFilters,
  sort?: string,
  order?: "asc" | "desc",
) => {
  try {

    return await db
      .select({
        checkIn: checkIns,
        userName: users.name,
        userEmail: users.email,
        userRole: users.role,
      })
      .from(checkIns)
      .innerJoin(users, eq(users.id, checkIns.userId))
      .where(checkInWhere(filters))
      .limit(RESULTS_PER_PAGE)
      .offset(offsetAmt)
      .orderBy(checkInOrder(sort, order));
  } catch (error) {
    console.log("Error fetching check-ins", error);
    return [];
  }
};

export const getNumCheckIns = async (filters?: CheckInListFilters) => {
  try {
    const [result] = await db
      .select({ count: count() })
      .from(checkIns)
      .innerJoin(users, eq(users.id, checkIns.userId))
      .where(checkInWhere(filters));

    return result.count;
  } catch (error) {
    console.log("Error fetching number of check-ins", error);
    return 0;
  }
};

export const getCheckInEvents = async () => {
  try {
    const events = await db
      .selectDistinct({ eventName: checkIns.eventName })
      .from(checkIns);
    return events.map((e) => e.eventName);
  } catch (error) {
    console.log("Error fetching check-in events", error);
    return [];
  }
};

export const getCheckInStats = async () => {
  try {
    const eventCounts = await db
      .select({
        eventName: checkIns.eventName,
        count: count(),
      })
      .from(checkIns)
      .groupBy(checkIns.eventName)
      .orderBy(desc(count()));

    const [total] = await db.select({ count: count() }).from(checkIns);

    return {
      total: total.count,
      events: eventCounts,
    };
  } catch (error) {
    console.log("Error fetching check-in stats", error);
    return { total: 0, events: [] };
  }
};

export const getAllCheckInsForDownload = async (
  filters?: CheckInListFilters,
) => {
  try {

    return await db
      .select({
        id: checkIns.id,
        eventName: checkIns.eventName,
        checkedInAt: checkIns.createdAt,
        userId: checkIns.userId,
        userName: users.name,
        userEmail: users.email,
        userRole: users.role,
      })
      .from(checkIns)
      .innerJoin(users, eq(users.id, checkIns.userId))
      .where(checkInWhere(filters))
      .orderBy(desc(checkIns.createdAt));
  } catch (error) {
    console.log("Error fetching all check-ins for download", error);
    return [];
  }
};
