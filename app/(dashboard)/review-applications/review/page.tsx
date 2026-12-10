import type { Metadata } from "next";

export const metadata: Metadata = { title: "Review Application" };

import { getCurrentUser } from "@/auth";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { and, eq, lt, sql } from "drizzle-orm";
import { applicationReviews, hackerApplications } from "@/lib/db/schema";
import { getTeamForUser } from "@/data/teams";
import ReviewInterface from "@/components/review/ReviewInterface";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ApplicationInfo from "@/components/ApplicationInfo";
import { Suspense } from "react";
import Link from "next/link";
import { isAdmin, isReviewer } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import LoadingApplication from "./loading-application";
import LoadingStats from "./loading-stats";
import { REVIEWS_PER_APP } from "@/lib/constants";

interface ReviewStats {
  totalReviews: number;
  averageRating: number;
}

export default async function ReviewsPage(props: {
  searchParams: Promise<{ applicationId?: string | string[] }>;
}) {
  const searchParams = await props.searchParams;
  const user = await getCurrentUser();

  if (!user?.id || !isReviewer(user.role)) {
    redirect("/");
  }

  const requestedId = Array.isArray(searchParams.applicationId)
    ? searchParams.applicationId[0]
    : searchParams.applicationId;
  // Direct review pins one application. Organizers stay on the queue.
  if (requestedId && !isAdmin(user.role)) {
    redirect("/review-applications");
  }

  // Fetch application and review stats in parallel
  const [nextApplication, reviewStats, ownReview] = await Promise.all([
    requestedId
      ? db
          .select()
          .from(hackerApplications)
          .where(eq(hackerApplications.id, requestedId))
          .limit(1)
          .execute()
      : db
          .select()
          .from(hackerApplications)
          .where(
            and(
              lt(hackerApplications.reviewCount, REVIEWS_PER_APP),
              eq(hackerApplications.submissionStatus, "submitted"),
              eq(hackerApplications.internalResult, "pending"),
              sql`NOT EXISTS (
            SELECT 1 FROM ${applicationReviews}
            WHERE ${applicationReviews.applicationId} = ${hackerApplications.id}
            AND ${applicationReviews.reviewerId} = ${user.id}
          )`,
            ),
          )
          .orderBy(sql`${hackerApplications.reviewCount} ASC, RANDOM()`)
          .limit(1)
          .execute(),
    // Get organizers's review stats using aggregates
    db
      .select({
        count: sql<number>`count(*)`,
        average: sql<number>`ROUND(AVG(${applicationReviews.rating})::numeric, 2)`,
      })
      .from(applicationReviews)
      .where(eq(applicationReviews.reviewerId, user.id))
      .execute(),
    requestedId
      ? db
          .select({ rating: applicationReviews.rating })
          .from(applicationReviews)
          .where(
            and(
              eq(applicationReviews.applicationId, requestedId),
              eq(applicationReviews.reviewerId, user.id),
            ),
          )
          .limit(1)
          .execute()
      : Promise.resolve([]),
  ]);

  const stats: ReviewStats = {
    totalReviews: reviewStats[0].count ?? 0,
    averageRating: reviewStats[0].average ?? 0,
  };

  const application = nextApplication[0] ?? null;
  const team = application ? await getTeamForUser(application.userId) : null;
  const alreadyReviewed = ownReview[0] ?? null;

  return (
    <div className="container max-w-screen-lg space-y-6 py-6 md:space-y-10">
      <Suspense fallback={<LoadingStats />}>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Your Review Stats</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-sm font-medium">Total Reviews</p>
                  <p className="text-2xl font-bold">{stats.totalReviews}</p>
                </div>
                <div>
                  <p className="text-sm font-medium">Avg. Rating</p>
                  <p className="text-2xl font-bold">{stats.averageRating}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </Suspense>

      {/* Application Review Section */}
      <Suspense fallback={<LoadingApplication />}>
        {requestedId && !application ? (
          <Card className="p-6">
            <div className="py-8 text-center">
              <p className="text-muted-foreground">
                This application could not be found.
              </p>
            </div>
          </Card>
        ) : application ? (
          <div className="space-y-4 md:space-y-8">
            {requestedId && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Reviewing this application only. Submitting stays on this
                  applicant.
                </p>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/applications/${application.userId}`}>
                    Back to application
                  </Link>
                </Button>
              </div>
            )}
            <ApplicationInfo
              hacker={application}
              hideBackgroundInfo
              team={team}
              canEditTravel={isAdmin(user.role)}
            />
            {requestedId && alreadyReviewed ? (
              <Card className="p-6">
                <p className="text-muted-foreground">
                  You already reviewed this application (
                  {alreadyReviewed.rating}/10).
                </p>
              </Card>
            ) : (
              <ReviewInterface initialApplication={application} />
            )}
          </div>
        ) : (
          <Card className="p-6">
            <div className="py-8 text-center">
              <p className="text-muted-foreground">
                No more applications to review!
              </p>
            </div>
          </Card>
        )}
      </Suspense>
    </div>
  );
}
