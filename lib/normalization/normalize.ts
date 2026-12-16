import { db } from "@/lib/db";
import { applicationReviews, hackerApplications } from "@/lib/db/schema";
import { sql } from "drizzle-orm";
import {
  TARGET_AVG,
  MIN_REVIEWS_THRESHOLD,
  SHRINKAGE_K,
  MIN_REVIEWER_SD,
} from "./config";

export interface ReviewerStats {
  reviewerId: string;
  avgRating: number;
  stdDev: number;
  reviewCount: number;
  shrunkMean: number;
  shrunkSd: number;
}

export interface NormalizationResult {
  globalAvg: number;
  globalStdDev: number;
  reviewersProcessed: number;
  applicationsUpdated: number;
  reviewerStats: ReviewerStats[];
  normalizedAt: Date;
}

export async function getReviewerStats(): Promise<{
  reviewerStats: Array<{
    reviewerId: string;
    avgRating: number;
    stdDev: number;
    reviewCount: number;
  }>;
  globalAvg: number;
  globalStdDev: number;
}> {
  // Calculate per-reviewer statistics
  const reviewerStats = await db
    .select({
      reviewerId: applicationReviews.reviewerId,
      avgRating: sql<number>`ROUND(AVG(${applicationReviews.rating})::numeric, 2)`,
      stdDev: sql<number>`COALESCE(ROUND(STDDEV(${applicationReviews.rating})::numeric, 2), 0)`,
      reviewCount: sql<number>`COUNT(${applicationReviews.id})`,
    })
    .from(applicationReviews)
    .groupBy(applicationReviews.reviewerId)
    .execute();

  // Calculate global statistics
  const globalStats = await db
    .select({
      avgRating: sql<number>`ROUND(AVG(${applicationReviews.rating})::numeric, 2)`,
      stdDev: sql<number>`COALESCE(ROUND(STDDEV(${applicationReviews.rating})::numeric, 2), 1)`,
    })
    .from(applicationReviews)
    .execute();

  const globalAvg = Number(globalStats[0]?.avgRating) || TARGET_AVG;
  const globalStdDev = Number(globalStats[0]?.stdDev) || 1;

  return { reviewerStats, globalAvg, globalStdDev };
}

export function shrunkReviewerStats(
  avgRating: number,
  stdDev: number,
  reviewCount: number,
  globalAvg: number,
  globalStdDev: number,
): { mean: number; sd: number } {
  const n = reviewCount;
  const gsd = globalStdDev || 1;
  const mean = (n * avgRating + SHRINKAGE_K * globalAvg) / (n + SHRINKAGE_K);
  const sd = Math.max(
    MIN_REVIEWER_SD,
    (n * stdDev + SHRINKAGE_K * gsd) / (n + SHRINKAGE_K),
  );
  return { mean, sd };
}

export function adjustRating(
  rating: number,
  reviewer: { mean: number; sd: number },
  globalStdDev: number,
): number {
  const z = (rating - reviewer.mean) / reviewer.sd;
  return Math.min(10, Math.max(0, TARGET_AVG + z * (globalStdDev || 1)));
}

export function calculateReviewerAdjustments(
  reviewerStats: Array<{
    reviewerId: string;
    avgRating: number;
    stdDev: number;
    reviewCount: number;
  }>,
  globalAvg: number,
  globalStdDev: number,
): ReviewerStats[] {
  return reviewerStats.map((reviewer) => {
    const avgRating = Number(reviewer.avgRating);
    const stdDev = Number(reviewer.stdDev);
    const reviewCount = Number(reviewer.reviewCount);
    const { mean, sd } = shrunkReviewerStats(
      avgRating,
      stdDev,
      reviewCount,
      globalAvg,
      globalStdDev,
    );
    return {
      reviewerId: reviewer.reviewerId,
      avgRating,
      stdDev,
      reviewCount,
      shrunkMean: mean,
      shrunkSd: sd,
    };
  });
}

export async function normalizeRatings(): Promise<NormalizationResult> {
  const { reviewerStats, globalAvg, globalStdDev } = await getReviewerStats();
  const processedStats = calculateReviewerAdjustments(
    reviewerStats,
    globalAvg,
    globalStdDev
  );

  // ponytail: adjusted_rating is an integer column, so each review rounds by up to 0.5.
  if (processedStats.length > 0) {
    const gsd = Number(globalStdDev) || 1;
    const valuesList = processedStats
      .map((r) => {
        const id = r.reviewerId.replace(/'/g, "''");
        return `('${id}', ${r.shrunkMean}::numeric, ${r.shrunkSd}::numeric)`;
      })
      .join(", ");

    await db.execute(sql.raw(`
      UPDATE "applicationReview" ar
      SET adjusted_rating = ROUND(
        LEAST(10::numeric, GREATEST(0::numeric,
          ${TARGET_AVG}::numeric + (ar.rating::numeric - rv.mean) / rv.sd * ${gsd}::numeric
        ))::numeric, 2)
      FROM (VALUES ${valuesList}) AS rv(reviewer_id, mean, sd)
      WHERE ar."reviewerId" = rv.reviewer_id
    `));
  }

  // Update normalizedAvgRating in hackerApplications (keep averageRating as raw)
  const updateResult = await db.execute(sql`
    UPDATE "hackerApplication" ha
    SET 
      "normalizedAvgRating" = subq.normalized_avg,
      "lastNormalizedAt" = NOW()
    FROM (
      SELECT 
        ar."applicationId",
        ROUND(AVG(ar.adjusted_rating) * 100)::integer as normalized_avg
      FROM "applicationReview" ar
      GROUP BY ar."applicationId"
    ) subq
    WHERE subq."applicationId" = ha.id
  `);

  const normalizedAt = new Date();
  const applicationsUpdated =
    typeof updateResult === "object" && "rowCount" in updateResult
      ? (updateResult.rowCount as number) || 0
      : 0;

  return {
    globalAvg,
    globalStdDev,
    reviewersProcessed: processedStats.length,
    applicationsUpdated,
    reviewerStats: processedStats,
    normalizedAt,
  };
}

export async function getReviewerAnalytics(): Promise<{
  reviewers: Array<{
    reviewerId: string;
    reviewerName: string;
    reviewCount: number;
    rawAvgRating: number;
    bias: number;
    stdDev: number;
    normalizedShift: number;
    reliabilityScore: number;
  }>;
  globalAvg: number;
  globalStdDev: number;
  harshestReviewer: { name: string; avg: number } | null;
  mostLenientReviewer: { name: string; avg: number } | null;
  avgBias: number;
  agreementRate: number;
}> {
  const { globalAvg, globalStdDev } = await getReviewerStats();

  // Get all reviewer stats with names
  const reviewerData = await db.execute(sql`
    SELECT 
      ar."reviewerId",
      u.name as "reviewerName",
      COUNT(ar.id)::integer as "reviewCount",
      ROUND(AVG(ar.rating)::numeric, 2) as "rawAvgRating",
      COALESCE(ROUND(STDDEV(ar.rating)::numeric, 2), 0) as "stdDev",
      ROUND(AVG(ar.adjusted_rating)::numeric, 2) as "adjustedAvg"
    FROM "applicationReview" ar
    INNER JOIN "user" u ON u.id = ar."reviewerId"
    GROUP BY ar."reviewerId", u.name
    HAVING COUNT(ar.id) >= ${MIN_REVIEWS_THRESHOLD}
    ORDER BY COUNT(ar.id) DESC
  `);

  const rows = ((reviewerData as unknown) as { rows: Array<{
    reviewerId: string;
    reviewerName: string;
    reviewCount: number;
    rawAvgRating: number;
    stdDev: number;
    adjustedAvg: number;
  }> }).rows || [];

  const reviewers = rows.map((row) => {
    const bias = Number(row.rawAvgRating) - globalAvg;
    const zScore = bias / (globalStdDev || 1);
    const reliabilityScore = Math.min(
      1.0,
      (row.reviewCount / MIN_REVIEWS_THRESHOLD) * (1 / (1 + Math.abs(zScore)))
    );
    const normalizedShift = row.adjustedAvg
      ? Number(row.adjustedAvg) - Number(row.rawAvgRating)
      : 0;

    return {
      reviewerId: row.reviewerId,
      reviewerName: row.reviewerName,
      reviewCount: row.reviewCount,
      rawAvgRating: Number(row.rawAvgRating),
      bias: Number(bias.toFixed(2)),
      stdDev: Number(row.stdDev),
      normalizedShift: Number(normalizedShift.toFixed(2)),
      reliabilityScore: Number(reliabilityScore.toFixed(2)),
    };
  });

  // Find harshest and most lenient
  const harshestReviewer =
    reviewers.length > 0
      ? reviewers.reduce((min, r) =>
          r.rawAvgRating < min.rawAvgRating ? r : min
        )
      : null;
  const mostLenientReviewer =
    reviewers.length > 0
      ? reviewers.reduce((max, r) =>
          r.rawAvgRating > max.rawAvgRating ? r : max
        )
      : null;

  // Calculate average bias
  const avgBias =
    reviewers.length > 0
      ? reviewers.reduce((sum, r) => sum + Math.abs(r.bias), 0) /
        reviewers.length
      : 0;

  // Calculate agreement rate (% of apps where rating spread <= 2)
  const agreementData = await db.execute(sql`
    SELECT 
      COUNT(CASE WHEN rating_spread <= 2 THEN 1 END)::float / 
      NULLIF(COUNT(*)::float, 0) * 100 as agreement_rate
    FROM (
      SELECT 
        "applicationId",
        MAX(rating) - MIN(rating) as rating_spread
      FROM "applicationReview"
      GROUP BY "applicationId"
      HAVING COUNT(*) >= 2
    ) spreads
  `);

  const agreementRate =
    (((agreementData as unknown) as { rows: Array<{ agreement_rate: number }> }).rows[0]
      ?.agreement_rate as number) || 0;

  return {
    reviewers,
    globalAvg,
    globalStdDev,
    harshestReviewer: harshestReviewer
      ? { name: harshestReviewer.reviewerName, avg: harshestReviewer.rawAvgRating }
      : null,
    mostLenientReviewer: mostLenientReviewer
      ? {
          name: mostLenientReviewer.reviewerName,
          avg: mostLenientReviewer.rawAvgRating,
        }
      : null,
    avgBias: Number(avgBias.toFixed(2)),
    agreementRate: Number(agreementRate.toFixed(1)),
  };
}
