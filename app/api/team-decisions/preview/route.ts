import { getCurrentUser } from "@/auth";
import { db } from "@/lib/db";
import { hackerApplications, teamMembers, teams, users } from "@/lib/db/schema";
import {
  classifyTeam,
  type TeamDecisionPreview,
  type TeamDecisionRow,
  type TeamDecisionTotals,
} from "@/lib/review/team-decisions";
import { isAdmin } from "@/lib/utils";
import { ApiResponse } from "@/types/api";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const previewSchema = z.object({
  cutoff: z.number().min(0).max(10),
});

export type { TeamDecisionPreview };

export async function POST(
  req: NextRequest,
): Promise<NextResponse<ApiResponse<TeamDecisionPreview>>> {
  const currentUser = await getCurrentUser();
  if (!currentUser?.id || !isAdmin(currentUser.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to perform this action." },
      { status: 403 },
    );
  }

  const parsed = previewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, message: "Invalid data provided." },
      { status: 400 },
    );
  }

  const rows = await db
    .select({
      teamId: teams.id,
      teamName: teams.name,
      userId: users.id,
      name: users.name,
      status: users.applicationStatus,
      decisionEmailSent: users.decisionEmailSent,
      normalizedAvgRating: hackerApplications.normalizedAvgRating,
      reviewCount: hackerApplications.reviewCount,
    })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .innerJoin(users, eq(users.id, teamMembers.userId))
    .innerJoin(
      hackerApplications,
      and(
        eq(hackerApplications.userId, teamMembers.userId),
        eq(hackerApplications.submissionStatus, "submitted"),
      ),
    );

  const grouped = new Map<string, { teamName: string; members: typeof rows }>();
  for (const row of rows) {
    const group = grouped.get(row.teamId) ?? { teamName: row.teamName, members: [] };
    group.members.push(row);
    grouped.set(row.teamId, group);
  }

  const teamsOut: TeamDecisionRow[] = [];
  for (const [teamId, group] of grouped) {
    const members = group.members.map((row) => ({
      userId: row.userId,
      name: row.name,
      status: row.status,
      normalized:
        row.normalizedAvgRating == null ? null : row.normalizedAvgRating / 100,
      reviewCount: row.reviewCount,
      decisionEmailSent: row.decisionEmailSent,
    }));
    const classified = classifyTeam(members, parsed.data.cutoff);
    if (!classified) continue;
    teamsOut.push({
      teamId,
      teamName: group.teamName,
      rule: classified.rule,
      acceptedCount: classified.acceptedCount,
      submittedCount: classified.submittedCount,
      remainingAvg: classified.remainingAvg,
      members,
      acceptUserIds: classified.acceptUserIds,
      waitlistUserIds: classified.waitlistUserIds,
    });
  }

  const order = { majority: 0, average: 1, below: 2, unreviewed: 3 };
  teamsOut.sort(
    (a, b) => order[a.rule] - order[b.rule] || a.teamName.localeCompare(b.teamName),
  );

  const totals: TeamDecisionTotals = {
    majorityTeams: 0,
    majorityPeople: 0,
    averageTeams: 0,
    averagePeople: 0,
    belowTeams: 0,
    unreviewedTeams: 0,
  };
  for (const team of teamsOut) {
    if (team.rule === "majority") {
      totals.majorityTeams++;
      totals.majorityPeople += team.acceptUserIds.length;
    } else if (team.rule === "average") {
      totals.averageTeams++;
      totals.averagePeople += team.acceptUserIds.length;
    } else if (team.rule === "below") {
      totals.belowTeams++;
    } else {
      totals.unreviewedTeams++;
    }
  }

  return NextResponse.json({
    success: true,
    message: "Team decisions loaded.",
    data: { cutoff: parsed.data.cutoff, teams: teamsOut, totals },
  });
}
