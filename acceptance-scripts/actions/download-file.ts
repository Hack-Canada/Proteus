"use server";

import { getCurrentUser } from "@/auth";
import { db } from "@/lib/db";
import { users, hackerApplications, rsvp } from "@/lib/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { getAllCheckInsForDownload } from "@/data/check-ins";
import { rsvpWhere, type RsvpListFilters } from "@/data/rsvps";
import { emailVerifiedWhere } from "@/lib/email-verified";
import { decisionEmailWhere } from "@/data/applications";

export const getDownloadableFile = async (
  entity: "users" | "applications",
  filter?: string,
  emailVerified?: string,
  decisionEmail?: string,
) => {
  const user = await getCurrentUser();

  if (!user || user.role !== "admin") {
    return {
      error: "Unauthorized",
    };
  }

  try {
    const verified = emailVerifiedWhere(emailVerified);

    if (entity === "users") {
      const conditions = [];
      if (filter && filter !== "all") {
        conditions.push(eq(users.applicationStatus, filter));
      }
      if (verified) conditions.push(verified);
      const query = db.select().from(users);
      return conditions.length > 0
        ? await query.where(and(...conditions))
        : await query;
    } else if (entity === "applications") {
      const conditions = [];
      if (filter && filter !== "all") {
        conditions.push(eq(hackerApplications.internalResult, filter));
      }
      const decision = decisionEmailWhere(decisionEmail);
      if (decision) conditions.push(decision);
      if (conditions.length === 0) {
        return await db.select().from(hackerApplications);
      }
      if (!decision) {
        return await db
          .select()
          .from(hackerApplications)
          .where(and(...conditions));
      }
      const rows = await db
        .select({ application: hackerApplications })
        .from(hackerApplications)
        .innerJoin(users, eq(users.id, hackerApplications.userId))
        .where(and(...conditions));
      return rows.map((row) => row.application);
    }
  } catch (error) {
    console.log("Error fetching data for download", error);
    return [];
  }
};

export const getDownloadableRsvpList = async (filters?: RsvpListFilters) => {
  const user = await getCurrentUser();

  if (!user || user.role !== "admin") {
    return { error: "Unauthorized" };
  }

  try {
    const rows = await db
      .select({
        name: users.name,
        email: users.email,
        tshirtSize: rsvp.tshirtSize,
        dietaryRestrictions: rsvp.dietaryRestrictions,
        emergencyContactName: rsvp.emergencyContactName,
        emergencyContactPhone: rsvp.emergencyContactPhoneNumber,
        emergencyContactRelation: rsvp.relationshipToParticipant,
        alternativePhone: rsvp.alternativePhoneNumber,
        mediaConsent: rsvp.mediaConsent,
        rsvpDate: rsvp.createdAt,
      })
      .from(rsvp)
      .innerJoin(users, eq(users.id, rsvp.userId))
      .where(rsvpWhere(filters))
      .orderBy(desc(rsvp.createdAt));

    return rows;
  } catch (error) {
    console.log("Error fetching RSVP data for download", error);
    return [];
  }
};

export const getDownloadableCheckIns = async (filters?: {
  name?: string;
  eventName?: string;
  emailVerified?: string;
}) => {
  const user = await getCurrentUser();

  if (!user || user.role !== "admin") {
    return {
      error: "Unauthorized",
    };
  }

  try {
    return await getAllCheckInsForDownload(filters);
  } catch (error) {
    console.log("Error fetching check-ins for download", error);
    return [];
  }
};
