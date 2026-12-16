import { inArray, sql, type SQL } from "drizzle-orm";

import {
  CONFIDENCE_WEIGHTS,
  MAX_REVIEWS_FOR_CONFIDENCE,
} from "@/lib/normalization/config";
import { hackerApplications } from "@/lib/db/schema";

export type DecisionStatus = "pending" | "waitlisted";

export type DecisionCriteria = {
  active: boolean;
  minRating: number;
  maxRating: number;
  minConfidence: number;
  maxConfidence: number;
  minReviewCount: number;
  statuses: DecisionStatus[];
};

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function num(value: string | string[] | undefined, fallback: number) {
  const parsed = Number(one(value));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function readDecisionCriteria(searchParams: {
  [key: string]: string | string[] | undefined;
}): DecisionCriteria {
  const active = one(searchParams.criteria) === "1";
  const statuses = (one(searchParams.decisionStatus) ?? "pending")
    .split(",")
    .filter((status): status is DecisionStatus =>
      status === "pending" || status === "waitlisted",
    );

  return {
    active,
    minRating: num(searchParams.minRating, 0),
    maxRating: num(searchParams.maxRating, 10),
    minConfidence: num(searchParams.minConf, 0),
    maxConfidence: num(searchParams.maxConf, 100),
    minReviewCount: num(searchParams.minReviews, 0),
    statuses,
  };
}

export function confidenceScore() {
  return sql`COALESCE((
    SELECT ROUND((
      (LEAST(COUNT(*)::float / ${MAX_REVIEWS_FOR_CONFIDENCE}, 1.0) * ${CONFIDENCE_WEIGHTS.reviewCount}) +
      (GREATEST(1.0 - (COALESCE(STDDEV(rating), 0)::float / 5.0), 0.0) * ${CONFIDENCE_WEIGHTS.agreement}) +
      (0.7 * ${CONFIDENCE_WEIGHTS.reliability})
    ) * 100)::integer
    FROM "applicationReview" ar
    WHERE ar."applicationId" = ${hackerApplications.id}
  ), 0)`;
}

/** Same bounds the bulk-decision panel sends to /api/criteria-preview. */
export function criteriaConditions(criteria: DecisionCriteria): SQL[] {
  if (!criteria.active) return [];

  const filters: SQL[] = [
    sql`COALESCE(${hackerApplications.reviewCount}, 0) >= ${criteria.minReviewCount}`,
  ];

  if (criteria.minRating > 0) {
    filters.push(
      sql`${hackerApplications.normalizedAvgRating} >= ${Math.round(criteria.minRating * 100)}`,
    );
  }
  if (criteria.maxRating < 10) {
    filters.push(
      sql`${hackerApplications.normalizedAvgRating} <= ${Math.round(criteria.maxRating * 100)}`,
    );
  }
  if (criteria.statuses.length === 0) {
    filters.push(sql`false`);
  } else {
    filters.push(inArray(hackerApplications.internalResult, criteria.statuses));
  }
  if (criteria.minConfidence > 0) {
    filters.push(sql`${confidenceScore()} >= ${criteria.minConfidence}`);
  }
  if (criteria.maxConfidence < 100) {
    filters.push(sql`${confidenceScore()} <= ${criteria.maxConfidence}`);
  }

  return filters;
}

function selfCheck() {
  const parsed = readDecisionCriteria({
    criteria: "1",
    minRating: "4",
    decisionStatus: "pending,nope",
    minReviews: "3",
  });
  if (!parsed.active || parsed.minRating !== 4) throw new Error("rating");
  if (parsed.statuses.join() !== "pending") throw new Error("status");
  if (parsed.minReviewCount !== 3) throw new Error("reviews");
  if (criteriaConditions({ ...parsed, active: false }).length !== 0) {
    throw new Error("inactive");
  }
}
selfCheck();
