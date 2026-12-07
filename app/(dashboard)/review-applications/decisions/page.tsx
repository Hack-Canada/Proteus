import type { Metadata } from "next";

export const metadata: Metadata = { title: "Decisions" };

import { getCurrentUser } from "@/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/utils";
import {
  hackerApplications,
  users,
} from "@/lib/db/schema";
import { and, desc, eq, sql, count } from "drizzle-orm";
import { emailVerifiedParam, emailVerifiedWhere } from "@/lib/email-verified";
import { EmailVerifiedFilter } from "@/components/search/EmailVerifiedSelect";
import Container from "@/components/Container";
import PageBanner from "@/components/PageBanner";
import AdminApplicationList from "@/components/review/AdminApplicationList";
import PaginationControls from "@/components/PaginationControls";
import { RESULTS_PER_PAGE } from "@/lib/constants";
import {
  CONFIDENCE_WEIGHTS,
  MAX_REVIEWS_FOR_CONFIDENCE,
} from "@/lib/normalization/config";
import { priorMarkFor, priorYearByEmails } from "@/lib/prior-year";

interface AdminApplicationsPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function AdminApplicationsPage(
  props: AdminApplicationsPageProps
) {
  const searchParams = await props.searchParams;
  const user = await getCurrentUser();

  if (!user?.id || !isAdmin(user.role)) {
    redirect("/");
  }

  const page = Number(searchParams["page"] ?? "1");
  const perPage = Number(searchParams["perPage"] ?? RESULTS_PER_PAGE);
  const start = (page - 1) * perPage;
  const sortField =
    (searchParams["sort"] as
      | "reviewCount"
      | "averageRating"
      | "normalizedAvgRating"
      | "confidence"
      | "internalResult") ?? "reviewCount";
  const sortOrder = (searchParams["order"] as "asc" | "desc") ?? "desc";

  const emailVerified = emailVerifiedParam(searchParams["verified"]);
  const verified = emailVerifiedWhere(emailVerified);
  const submitted = eq(hackerApplications.submissionStatus, "submitted");
  const listWhere = verified ? and(submitted, verified) : submitted;

  const params = new URLSearchParams();
  params.set("sort", sortField);
  params.set("order", sortOrder);
  if (emailVerified) params.set("verified", emailVerified);

  // Get last normalized timestamp
  const lastNormalizedResult = await db
    .select({
      lastNormalizedAt: sql<Date | null>`MAX(${hackerApplications.lastNormalizedAt})`,
    })
    .from(hackerApplications)
    .execute();
  const lastNormalizedAt = lastNormalizedResult[0]?.lastNormalizedAt || null;

  const [totalApplications, applications, statusCounts] = await Promise.all([
    (verified
      ? db
          .select({ count: count() })
          .from(hackerApplications)
          .innerJoin(users, eq(users.id, hackerApplications.userId))
          .where(listWhere)
      : db
          .select({ count: count() })
          .from(hackerApplications)
          .where(submitted)
    ).then((result) => result[0].count),
    db
      .select({
        id: hackerApplications.id,
        firstName: hackerApplications.firstName,
        lastName: hackerApplications.lastName,
        email: hackerApplications.email,
        applicationType: hackerApplications.applicationType,
        reviewCount: hackerApplications.reviewCount,
        averageRating: hackerApplications.averageRating,
        normalizedAvgRating: hackerApplications.normalizedAvgRating,
        internalResult: hackerApplications.internalResult,
        decisionEmailSent: users.decisionEmailSent,
        userId: hackerApplications.userId,
        lastNormalizedAt: hackerApplications.lastNormalizedAt,
        // Calculate confidence score via subquery
        confidence: sql<number>`
          COALESCE((
            SELECT 
              ROUND((
                (LEAST(COUNT(*)::float / ${MAX_REVIEWS_FOR_CONFIDENCE}, 1.0) * ${CONFIDENCE_WEIGHTS.reviewCount}) +
                (GREATEST(1.0 - (COALESCE(STDDEV(rating), 0)::float / 5.0), 0.0) * ${CONFIDENCE_WEIGHTS.agreement}) +
                (0.7 * ${CONFIDENCE_WEIGHTS.reliability})
              ) * 100)::integer
            FROM "applicationReview" ar
            WHERE ar."applicationId" = ${hackerApplications.id}
          ), 0)
        `,
      })
      .from(hackerApplications)
      .innerJoin(users, eq(users.id, hackerApplications.userId))
      .where(listWhere)
      .orderBy(
        (() => {
          switch (sortField) {
            case "reviewCount":
              return sortOrder === "asc"
                ? hackerApplications.reviewCount
                : desc(hackerApplications.reviewCount);
            case "averageRating":
              return sortOrder === "asc"
                ? hackerApplications.averageRating
                : desc(hackerApplications.averageRating);
            case "normalizedAvgRating":
              return sortOrder === "asc"
                ? hackerApplications.normalizedAvgRating
                : desc(hackerApplications.normalizedAvgRating);
            case "confidence": {
              const confidenceExpr = sql`COALESCE((
                SELECT ROUND((
                  (LEAST(COUNT(*)::float / ${MAX_REVIEWS_FOR_CONFIDENCE}, 1.0) * ${CONFIDENCE_WEIGHTS.reviewCount}) +
                  (GREATEST(1.0 - (COALESCE(STDDEV(rating), 0)::float / 5.0), 0.0) * ${CONFIDENCE_WEIGHTS.agreement}) +
                  (0.7 * ${CONFIDENCE_WEIGHTS.reliability})
                ) * 100)::integer
                FROM "applicationReview" ar
                WHERE ar."applicationId" = ${hackerApplications.id}
              ), 0)`;
              return sortOrder === "asc"
                ? sql`${confidenceExpr} ASC`
                : sql`${confidenceExpr} DESC`;
            }
            case "internalResult":
              return sortOrder === "asc"
                ? hackerApplications.internalResult
                : desc(hackerApplications.internalResult);
            default:
              return desc(hackerApplications.createdAt);
          }
        })()
      )
      .limit(perPage)
      .offset(start),
    // Fetch status counts for the summary bar
    db
      .select({
        status: hackerApplications.internalResult,
        count: count(),
      })
      .from(hackerApplications)
      .where(eq(hackerApplications.submissionStatus, "submitted"))
      .groupBy(hackerApplications.internalResult)
      .then((results) => {
        const counts = {
          pending: 0,
          accepted: 0,
          rejected: 0,
          waitlisted: 0,
        };
        for (const row of results) {
          const status = row.status as keyof typeof counts;
          if (status in counts) {
            counts[status] = row.count;
          }
        }
        return counts;
      }),
  ]);

  const prior = await priorYearByEmails(applications.map((app) => app.email));
  const listed = applications.map((app) => ({
    ...app,
    priorMark: priorMarkFor(prior, app.email),
  }));

  return (
    <Container className="space-y-6 md:space-y-10">
      <PageBanner
        backButton
        heading="Review Applications"
        subheading="Review and manage submitted hacker applications. View internal results and update application statuses."
      />

      <div className="space-y-4 md:space-y-6">
        <div className="flex justify-end">
          <EmailVerifiedFilter />
        </div>
        {listed.length > 0 && (
          <p className="text-sm font-medium text-muted-foreground max-md:text-center">
            Displaying users {start + 1} - {start + listed.length} from{" "}
            <span className="text-foreground">{totalApplications}</span> users
          </p>
        )}

        <div className="space-y-6">
          {listed.length > 0 ? (
            <>
              <AdminApplicationList
                applications={listed}
                lastNormalizedAt={lastNormalizedAt}
                statusCounts={statusCounts}
              />
              <PaginationControls
                totalNumOfUsers={totalApplications}
                table="decisions"
                search={params.toString()}
                className="mx-auto mt-8 max-w-lg rounded-xl border bg-card p-3 shadow-sm transition-all duration-200 hover:shadow-md"
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {emailVerified
                ? "No applications match this email verification filter."
                : "No applications have been submitted yet."}
            </p>
          )}
        </div>
      </div>
    </Container>
  );
}
