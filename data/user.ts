import { RESULTS_PER_PAGE } from "@/lib/constants";
import { db, ensureDecisionEmailColumn } from "@/lib/db";
import { users, accounts, profiles, profileIntegrations } from "@/lib/db/schema";
import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm";
import { emailVerifiedWhere } from "@/lib/email-verified";

type User = typeof users.$inferSelect;

export type UserWithAccounts = User & {
  accounts: Array<{
    provider: string;
    type: string;
  }>;
};

/**
 * Retrieves a user by their ID from the database with their OAuth accounts.
 *
 * @param {string} id - The ID of the user to retrieve.
 * @return {Promise<UserWithAccounts | null>} The user object with accounts if found, otherwise null.
 */
export const getUserById: (id: string) => Promise<UserWithAccounts | null> = async (
  id: string,
): Promise<UserWithAccounts | null> => {
  try {
    await ensureDecisionEmailColumn();
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) return null;

    const userAccounts = await db
      .select({
        provider: accounts.provider,
        type: accounts.type,
      })
      .from(accounts)
      .where(eq(accounts.userId, id));

    return {
      ...user,
      accounts: userAccounts,
    };
  } catch (error) {
    console.log("Error fetching user with ID: " + id, error);
    return null;
  }
};

export const getAdminUsers = async () => {
  try {
    return await db
      .select()
      .from(users)
      .where(eq(users.role, "admin"))
      .orderBy(desc(users.createdAt));
  } catch (error) {
    console.log("Error fetching admin users", error);
    return [];
  }
};

// getting list of top offset+RESULTS_PER_PAGE users in db
export const getAllUsers = async (offsetAmt: number = 0) => {
  try {
    return await db
      .select()
      .from(users)
      .limit(RESULTS_PER_PAGE)
      .offset(offsetAmt)
      .orderBy(desc(users.createdAt));
  } catch (error) {
    console.log("Error fetching all users", error);
    return [];
  }
};

export const getAdminsAndOrganizers = async () => {
  try {
    return await db
      .select()
      .from(users)
      .where(or(eq(users.role, "admin"), eq(users.role, "organizer")))
      .orderBy(desc(users.createdAt));
  } catch (error) {
    console.log("Error fetching admins and organizers", error);
    return [];
  }
};

export const getUsersByRoles = async (roles: string[]) => {
  try {
    return await db
      .select()
      .from(users)
      .where(or(...roles.map((role) => eq(users.role, role))))
      .orderBy(desc(users.createdAt));
  } catch (error) {
    console.log("Error fetching users by roles", error);
    return [];
  }
};

// getting total num of users
export const getNumUsers = async () => {
  try {
    const res = await db.select({ count: count() }).from(users);
    return res[0].count;
  } catch (error) {
    console.log("Error fetching number of users", error);
    return null;
  }
};

function userSearchConditions(
  role: string,
  name: string,
  email: string,
  status: string,
  emailVerified?: string,
) {
  const conditions = [];

  if (role !== "all") {
    conditions.push(eq(users.role, role));
  }

  if (name) {
    conditions.push(ilike(users.name, `%${name}%`));
  }

  if (email) {
    conditions.push(ilike(users.email, `%${email}%`));
  }

  if (status !== "all") {
    if (status === "noApplication") {
      conditions.push(eq(users.applicationStatus, "not_applied"));
    } else {
      conditions.push(eq(users.applicationStatus, status));
    }
  }

  const verified = emailVerifiedWhere(emailVerified);
  if (verified) conditions.push(verified);

  return conditions;
}

function userOrder(sort?: string, order?: "asc" | "desc") {
  const dir = order === "asc" ? asc : desc;
  switch (sort) {
    case "name":
      return dir(users.name);
    case "email":
      return dir(users.email);
    case "role":
      return dir(users.role);
    case "status":
      return dir(users.applicationStatus);
    default:
      return desc(users.createdAt);
  }
}

export const getUsersSearch = async (
  role: string,
  name: string,
  email: string,
  status: string,
  offsetAmt: number,
  emailVerified?: string,
  sort?: string,
  order?: "asc" | "desc",
) => {
  try {
    const conditions = userSearchConditions(
      role,
      name,
      email,
      status,
      emailVerified,
    );

    return await db
      .select()
      .from(users)
      .limit(RESULTS_PER_PAGE)
      .offset(offsetAmt)
      .orderBy(userOrder(sort, order))
      .where(and(...conditions));
  } catch (error) {
    console.log("Error searching users", error);
    return [];
  }
};

export const getNumUsersSearch = async (
  role: string,
  name: string,
  email: string,
  status: string,
  emailVerified?: string,
) => {
  try {
    const conditions = userSearchConditions(
      role,
      name,
      email,
      status,
      emailVerified,
    );

    const results = await db
      .select({ count: count() })
      .from(users)
      .where(and(...conditions));

    return results[0].count;
  } catch (error) {
    console.log("Error fetching number of users", error);
    return 0;
  }
};

// The hacker's public profile from the portal. Null when they haven't made one.
export const getUserProfile = async (userId: string) => {
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!profile) return null;

  const links = await db
    .select({
      platform: profileIntegrations.platform,
      url: profileIntegrations.url,
    })
    .from(profileIntegrations)
    .where(eq(profileIntegrations.profileId, profile.id));

  return { ...profile, links };
};
