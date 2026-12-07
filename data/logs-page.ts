import { RESULTS_PER_PAGE } from "@/lib/constants";
import { db } from "@/lib/db";
import { auditLogs, users } from "@/lib/db/schema";
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  ne,
  or,
  type SQL,
} from "drizzle-orm";

interface GetLogsProps {
  page?: string;
  perPage?: string;
  search?: string;
  action?: string;
  entityType?: string;
  fromDate?: string;
  toDate?: string;
  flag?: string;
}

const ACTIONS = ["create", "update", "delete", "view"] as const;

export const LOG_FLAG_KEYS = [
  "failed-logins",
  "unauthorized",
  "role-escalations",
  "bulk-updates",
  "errors",
] as const;

export type LogFlagKey = (typeof LOG_FLAG_KEYS)[number];

function parseDay(value: string | undefined, end = false) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(end ? `${value}T23:59:59` : `${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function likePattern(value: string) {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

/** Same predicates as the five counts. A flag the page does not know is ignored. */
export function flagCondition(flag: string | undefined): SQL | undefined {
  switch (flag) {
    case "failed-logins":
      return and(
        eq(auditLogs.entityType, "session"),
        ilike(auditLogs.metadata, "%Failed login%"),
      );
    case "unauthorized":
      return ilike(auditLogs.metadata, "%Unauthorized%");
    case "role-escalations":
      return and(
        eq(auditLogs.entityType, "user"),
        ilike(auditLogs.newValue, '%"role":"admin"%'),
      );
    case "bulk-updates":
      return eq(auditLogs.entityType, "bulk-status-update");
    case "errors":
      return and(
        or(
          ilike(auditLogs.metadata, "%Failed%"),
          ilike(auditLogs.metadata, "%error%"),
        ),
        ne(auditLogs.entityType, "session"),
      );
    default:
      return undefined;
  }
}

export const getLogs = async ({
  page = "1",
  perPage = RESULTS_PER_PAGE.toString(),
  search = "",
  action,
  entityType,
  fromDate,
  toDate,
  flag,
}: GetLogsProps = {}) => {
  const perPageNum = Math.min(
    Math.max(Number(perPage) || RESULTS_PER_PAGE, 1),
    100,
  );
  const pageNum = Math.max(Number(page) || 1, 1);
  const start = (pageNum - 1) * perPageNum;
  const safeSearch = search.trim().slice(0, 200);
  const from = parseDay(fromDate);
  const to = parseDay(toDate, true);
  const activeAction = ACTIONS.find((item) => item === action);
  const activeFlag = flagCondition(flag);

  const conditions: SQL[] = [];
  if (activeAction) conditions.push(eq(auditLogs.action, activeAction));
  if (entityType && entityType !== "all")
    conditions.push(eq(auditLogs.entityType, entityType));
  if (from) conditions.push(gte(auditLogs.createdAt, from));
  if (to) conditions.push(lte(auditLogs.createdAt, to));
  if (activeFlag) conditions.push(activeFlag);

  if (safeSearch) {
    const pattern = likePattern(safeSearch);
    // ponytail: ILIKE scan across the log text, plus at most 50 matching users. Upgrade path is a trigram index if this table gets large.
    const textMatch = or(
      ilike(auditLogs.metadata, pattern),
      ilike(auditLogs.previousValue, pattern),
      ilike(auditLogs.newValue, pattern),
      ilike(auditLogs.entityId, pattern),
      ilike(auditLogs.entityType, pattern),
      ilike(auditLogs.action, pattern),
    );
    const matchedUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(or(ilike(users.name, pattern), ilike(users.email, pattern)))
      .limit(50);
    const ids = matchedUsers.map((user) => user.id);
    const searchCondition =
      ids.length > 0 && textMatch
        ? or(textMatch, inArray(auditLogs.userId, ids))
        : textMatch;
    if (searchCondition) conditions.push(searchCondition);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [countResult] = await db
    .select({ count: count() })
    .from(auditLogs)
    .where(whereClause);
  const logs = await db
    .select()
    .from(auditLogs)
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt))
    .limit(perPageNum)
    .offset(start);

  const params = new URLSearchParams();
  if (safeSearch) params.set("search", safeSearch);
  if (activeAction) params.set("action", activeAction);
  if (entityType && entityType !== "all") params.set("entityType", entityType);
  if (from && fromDate) params.set("fromDate", fromDate);
  if (to && toDate) params.set("toDate", toDate);
  if (activeFlag && flag) params.set("flag", flag);

  return {
    logs,
    totalLogs: Number(countResult.count),
    start,
    params: params.toString(),
  };
};

export const getDistinctEntityTypes = async () => {
  try {
    const results = await db
      .selectDistinct({ entityType: auditLogs.entityType })
      .from(auditLogs);
    return results.map((row) => row.entityType);
  } catch {
    return [];
  }
};

export interface LogFlags {
  failedLogins: number;
  unauthorizedAttempts: number;
  roleEscalations: number;
  bulkUpdates: number;
  errors: number;
}

export const getLogFlags = async (): Promise<LogFlags> => {
  try {
    const keys = [
      "failed-logins",
      "unauthorized",
      "role-escalations",
      "bulk-updates",
      "errors",
    ] as const;
    const counts = await Promise.all(
      keys.map(async (key) => {
        const [row] = await db
          .select({ count: count() })
          .from(auditLogs)
          .where(flagCondition(key));
        return Number(row.count);
      }),
    );
    return {
      failedLogins: counts[0],
      unauthorizedAttempts: counts[1],
      roleEscalations: counts[2],
      bulkUpdates: counts[3],
      errors: counts[4],
    };
  } catch (error) {
    console.error("Error fetching log flags:", error);
    return {
      failedLogins: 0,
      unauthorizedAttempts: 0,
      roleEscalations: 0,
      bulkUpdates: 0,
      errors: 0,
    };
  }
};
