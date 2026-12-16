export type TeamRule = "majority" | "average" | "below" | "unreviewed";

export type TeamDecisionMember = {
  userId: string;
  name: string;
  status: string;
  normalized: number | null;
  reviewCount: number;
  decisionEmailSent: boolean | null;
};

export type TeamDecisionRow = {
  teamId: string;
  teamName: string;
  rule: TeamRule;
  acceptedCount: number;
  submittedCount: number;
  remainingAvg: number | null;
  members: TeamDecisionMember[];
  acceptUserIds: string[];
  waitlistUserIds: string[];
};

export type TeamDecisionPreview = {
  cutoff: number;
  teams: TeamDecisionRow[];
  totals: TeamDecisionTotals;
};

export type TeamDecisionTotals = {
  majorityTeams: number;
  majorityPeople: number;
  averageTeams: number;
  averagePeople: number;
  belowTeams: number;
  unreviewedTeams: number;
};

export type TeamMemberInput = {
  userId: string;
  status: string;
  normalized: number | null;
  reviewCount: number;
};

export type TeamClassification = {
  rule: TeamRule;
  acceptedCount: number;
  submittedCount: number;
  remainingAvg: number | null;
  acceptUserIds: string[];
  waitlistUserIds: string[];
};

const reviewed = (member: TeamMemberInput) =>
  member.reviewCount > 0 && member.normalized != null;

export function remainingMeetReviewCount(
  members: { status: string; reviewCount: number }[],
  minReviews: number,
) {
  return members
    .filter((member) => member.status !== "accepted")
    .every((member) => member.reviewCount >= minReviews);
}

export function classifyTeam(
  members: TeamMemberInput[],
  cutoff: number,
): TeamClassification | null {
  if (members.length < 2) return null;

  const accepted = members.filter((member) => member.status === "accepted");
  const remaining = members.filter((member) => member.status !== "accepted");
  if (remaining.length === 0) return null;

  const base = {
    acceptedCount: accepted.length,
    submittedCount: members.length,
  };
  const reviewedRemaining = remaining.filter(reviewed);

  if (accepted.length / members.length >= 0.5) {
    return {
      ...base,
      rule: "majority",
      remainingAvg: null,
      acceptUserIds: remaining.map((member) => member.userId),
      waitlistUserIds: [],
    };
  }

  if (reviewedRemaining.length === 0) {
    return {
      ...base,
      rule: "unreviewed",
      remainingAvg: null,
      acceptUserIds: [],
      waitlistUserIds: [],
    };
  }

  const remainingAvg =
    reviewedRemaining.reduce((sum, member) => sum + (member.normalized ?? 0), 0) /
    reviewedRemaining.length;

  if (remainingAvg >= cutoff) {
    return {
      ...base,
      rule: "average",
      remainingAvg,
      acceptUserIds: remaining.map((member) => member.userId),
      waitlistUserIds: [],
    };
  }

  return {
    ...base,
    rule: "below",
    remainingAvg,
    acceptUserIds: [],
    waitlistUserIds: reviewedRemaining
      .filter((member) => member.status !== "waitlisted")
      .map((member) => member.userId),
  };
}
