"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  remainingMeetReviewCount,
  type TeamDecisionPreview,
  type TeamDecisionRow,
} from "@/lib/review/team-decisions";
import CriteriaConfirmDialog from "./CriteriaConfirmDialog";

type Counts = {
  pending: number;
  accepted: number;
  rejected: number;
  waitlisted: number;
};

function matchesFilters(team: TeamDecisionRow, minReviews: number) {
  return team.rule === "average" && remainingMeetReviewCount(team.members, minReviews);
}

function statusClass(status: string) {
  if (status === "accepted") return "border-green-600/40 text-green-700 dark:text-green-400";
  if (status === "rejected") return "border-red-600/40 text-red-700 dark:text-red-400";
  if (status === "waitlisted") return "border-yellow-600/40 text-yellow-700 dark:text-yellow-400";
  return "text-muted-foreground";
}

function ruleLabel(team: TeamDecisionRow, cutoff: number) {
  if (team.rule === "majority") return "Half accepted";
  if (team.rule === "average") return `Average ${team.remainingAvg?.toFixed(1)}`;
  if (team.rule === "below") return `Below ${cutoff.toFixed(1)}`;
  return "No reviews yet";
}

function MemberChips({ team }: { team: TeamDecisionRow }) {
  const accepting = new Set(team.acceptUserIds);
  return (
    <div className="flex flex-wrap gap-1.5">
      {team.members.map((member) => (
        <Link
          key={member.userId}
          href={`/applications/${member.userId}`}
          className={cn(
            "rounded-md border px-2 py-0.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2",
            statusClass(member.status),
            accepting.has(member.userId) && "border-foreground font-medium",
          )}
        >
          {member.name}{" "}
          {member.normalized == null
            ? "no review"
            : `${member.normalized.toFixed(1)} · ${member.reviewCount}`}
        </Link>
      ))}
    </div>
  );
}

export default function TeamDecisionsPanel({
  statusCounts,
  onSuccess,
}: {
  statusCounts: Counts;
  onSuccess?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [cutoff, setCutoff] = useState(6);
  const [minReviews, setMinReviews] = useState(0);
  const [query, setQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [preview, setPreview] = useState<TeamDecisionPreview | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<
    | {
        action: "accepted" | "waitlisted";
        userIds: string[];
        teamCount: number;
        summary: string;
      }
    | null
  >(null);

  useEffect(() => {
    if (!isOpen) return;
    const timeoutId = setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await fetch("/api/team-decisions/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cutoff }),
        });
        const data = await res.json();
        if (data.success && data.data) setPreview(data.data as TeamDecisionPreview);
      } catch (error) {
        console.error("Failed to preview team decisions:", error);
      } finally {
        setIsLoading(false);
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [isOpen, cutoff]);

  const teams = useMemo(() => {
    const rows = preview?.teams ?? [];
    return [...rows].sort((a, b) => {
      const rank = (team: TeamDecisionRow) => (matchesFilters(team, minReviews) ? 0 : 1);
      return rank(a) - rank(b) || a.teamName.localeCompare(b.teamName);
    });
  }, [preview, minReviews]);

  const needle = query.trim().toLowerCase();
  const visible = needle
    ? teams.filter(
        (team) =>
          team.teamName.toLowerCase().includes(needle) ||
          team.members.some((member) => member.name.toLowerCase().includes(needle)),
      )
    : teams;

  useEffect(() => {
    setSelected(
      new Set(teams.filter((team) => matchesFilters(team, minReviews)).map((team) => team.teamId)),
    );
  }, [teams, minReviews]);

  const chosen = teams.filter((team) => selected.has(team.teamId));
  const acceptIds = [...new Set(chosen.flatMap((team) => team.acceptUserIds))];
  const halfAccepted = teams.filter((team) => team.rule === "majority");
  const atCutoff = teams.filter((team) => matchesFilters(team, minReviews));
  const belowCutoff = teams.filter((team) => team.rule === "below");
  const below = belowCutoff.filter((team) =>
    remainingMeetReviewCount(team.members, minReviews),
  );
  const waitlistIds = [...new Set(below.flatMap((team) => team.waitlistUserIds))];

  const rejectedInSelection = chosen.flatMap((team) =>
    team.members.filter(
      (member) =>
        member.status === "rejected" && team.acceptUserIds.includes(member.userId),
    ),
  );
  const alreadyEmailed = rejectedInSelection.filter(
    (member) => member.decisionEmailSent,
  ).length;

  const selectableIds = atCutoff.map((team) => team.teamId);
  const halfAcceptedIds = halfAccepted.map((team) => team.teamId);
  const allChecked =
    selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const halfChecked =
    halfAcceptedIds.length > 0 && halfAcceptedIds.every((id) => selected.has(id));

  const setIds = (ids: string[], checked: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const projected = useMemo(() => {
    if (!confirm) return statusCounts;
    const next = { ...statusCounts };
    const byId = new Map(
      teams.flatMap((team) => team.members.map((member) => [member.userId, member.status])),
    );
    for (const userId of confirm.userIds) {
      const from = byId.get(userId);
      if (
        from === "pending" ||
        from === "accepted" ||
        from === "rejected" ||
        from === "waitlisted"
      ) {
        if (from === confirm.action) continue;
        next[from] = Math.max(0, next[from] - 1);
        next[confirm.action]++;
      }
    }
    return next;
  }, [confirm, statusCounts, teams]);

  const toggle = (teamId: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(teamId)) next.delete(teamId);
      else next.add(teamId);
      return next;
    });
  };

  return (
    <>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <Card>
          <CollapsibleTrigger asChild>
            <CardHeader className="cursor-pointer transition-colors hover:bg-muted/50">
              <CardTitle className="flex items-center justify-between text-base">
                <span>Team decisions</span>
                {isOpen ? <ChevronUp className="size-5" /> : <ChevronDown className="size-5" />}
              </CardTitle>
            </CardHeader>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="space-y-6 pt-0">
              <div className="grid max-w-3xl gap-6 sm:grid-cols-2">
                <div className="space-y-3">
                  <Label className="text-sm font-medium">
                    Average cutoff {cutoff.toFixed(1)}
                  </Label>
                  <Slider
                    value={[cutoff]}
                    onValueChange={([value]) => setCutoff(value)}
                    min={0}
                    max={10}
                    step={0.5}
                    aria-label="Average cutoff"
                  />
                </div>
                <div className="space-y-3">
                  <Label className="text-sm font-medium">
                    Reviews on remaining members{" "}
                    {minReviews === 0 ? "any" : `${minReviews}+`}
                  </Label>
                  <Slider
                    value={[minReviews]}
                    onValueChange={([value]) => setMinReviews(value)}
                    min={0}
                    max={5}
                    step={1}
                    aria-label="Minimum reviews on remaining members"
                  />
                </div>
              </div>

              <div className="grid gap-3 text-sm sm:grid-cols-3">
                <p className="flex items-start gap-2">
                  <Checkbox
                    checked={halfChecked}
                    onCheckedChange={(checked) => setIds(halfAcceptedIds, checked === true)}
                    disabled={halfAcceptedIds.length === 0}
                    aria-label="Select half accepted teams"
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-medium">{halfAccepted.length} teams</span> already
                    half accepted
                  </span>
                </p>
                <p>
                  <span className="font-medium">{atCutoff.length} teams</span> at or above{" "}
                  {cutoff.toFixed(1)},{" "}
                  {atCutoff.reduce((sum, team) => sum + team.acceptUserIds.length, 0)} people
                  to accept
                </p>
                <p>
                  <span className="font-medium">{belowCutoff.length} teams</span> below{" "}
                  {cutoff.toFixed(1)}, left to individual criteria
                  {isLoading && <Loader2 className="ml-2 inline size-4 animate-spin" />}
                </p>
              </div>

              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search teams or members"
                aria-label="Search teams or members"
                className="max-w-sm"
              />

              {teams.length === 0 && !isLoading ? (
                <p className="text-sm text-muted-foreground">
                  No teams need a decision at this cutoff.
                </p>
              ) : visible.length === 0 ? (
                <p className="text-sm text-muted-foreground">No teams match that search.</p>
              ) : (
                <>
                  <div className="hidden max-h-[calc(3rem+30*3.5rem)] overflow-y-auto md:block">
                    <table className="w-full caption-bottom text-sm">
                      <TableHeader className="sticky top-0 z-10 bg-card">
                        <TableRow>
                          <TableHead className="sticky top-0 z-10 w-10 bg-card">
                            <Checkbox
                              checked={allChecked}
                              onCheckedChange={(checked) =>
                                setIds(selectableIds, checked === true)
                              }
                              aria-label="Select teams to accept"
                              disabled={selectableIds.length === 0}
                            />
                          </TableHead>
                          <TableHead className="sticky top-0 z-10 bg-card">Team</TableHead>
                          <TableHead className="sticky top-0 z-10 bg-card">Rule</TableHead>
                          <TableHead className="sticky top-0 z-10 bg-card">Accepted</TableHead>
                          <TableHead className="sticky top-0 z-10 bg-card">Average</TableHead>
                          <TableHead className="sticky top-0 z-10 bg-card">Members</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visible.map((team) => (
                          <TableRow key={team.teamId}>
                            <TableCell>
                              <Checkbox
                                checked={selected.has(team.teamId)}
                                onCheckedChange={() => toggle(team.teamId)}
                                disabled={
                                  team.rule !== "majority" &&
                                  !matchesFilters(team, minReviews)
                                }
                                aria-label={`Select ${team.teamName}`}
                              />
                            </TableCell>
                            <TableCell className="font-medium">{team.teamName}</TableCell>
                            <TableCell>{ruleLabel(team, cutoff)}</TableCell>
                            <TableCell>
                              {team.acceptedCount} of {team.submittedCount}
                            </TableCell>
                            <TableCell>
                              {team.remainingAvg == null ? "—" : team.remainingAvg.toFixed(1)}
                            </TableCell>
                            <TableCell>
                              <MemberChips team={team} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </table>
                  </div>

                  <ul
                    className="max-h-[calc(30*5.5rem)] space-y-3 overflow-y-auto md:hidden"
                  >
                    {visible.map((team) => (
                      <li key={team.teamId} className="space-y-2 rounded-lg border p-3">
                        <div className="flex items-start gap-3">
                          <Checkbox
                            checked={selected.has(team.teamId)}
                            onCheckedChange={() => toggle(team.teamId)}
                            disabled={
                              team.rule !== "majority" && !matchesFilters(team, minReviews)
                            }
                            aria-label={`Select ${team.teamName}`}
                            className="mt-1"
                          />
                          <div className="min-w-0 space-y-1">
                            <p className="font-medium">{team.teamName}</p>
                            <p className="text-sm text-muted-foreground">
                              {ruleLabel(team, cutoff)} · {team.acceptedCount} of{" "}
                              {team.submittedCount} accepted
                              {team.remainingAvg != null &&
                                ` · average ${team.remainingAvg.toFixed(1)}`}
                            </p>
                          </div>
                        </div>
                        <MemberChips team={team} />
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {rejectedInSelection.length > 0 && (
                <div className="flex items-start gap-2 rounded-md bg-yellow-100 p-3 text-sm text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {rejectedInSelection.length}{" "}
                    {rejectedInSelection.length === 1 ? "person was" : "people were"} rejected
                    {alreadyEmailed > 0 &&
                      `, ${alreadyEmailed} already got the rejection email`}
                    . Accepting them sends an acceptance email.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3">
                <Button
                  variant="outline"
                  disabled={waitlistIds.length === 0}
                  onClick={() =>
                    setConfirm({
                      action: "waitlisted",
                      userIds: waitlistIds,
                      teamCount: below.filter((team) => team.waitlistUserIds.length > 0)
                        .length,
                      summary: `Reviewed members of teams below the ${cutoff.toFixed(1)} average${
                        minReviews > 0
                          ? `, each with at least ${minReviews} reviews`
                          : ""
                      }. People with no reviews stay pending.`,
                    })
                  }
                >
                  Waitlist below cutoff ({waitlistIds.length})
                </Button>
                <Button
                  className="bg-green-600 hover:bg-green-700"
                  disabled={acceptIds.length === 0}
                  onClick={() =>
                    setConfirm({
                      action: "accepted",
                      userIds: acceptIds,
                      teamCount: chosen.length,
                      summary: `Checked teams only. Cutoff matches are checked for you. Half-accepted teams are included when their box is checked.`,
                    })
                  }
                >
                  Accept {acceptIds.length} {acceptIds.length === 1 ? "person" : "people"}
                </Button>
              </div>
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      {confirm && (
        <CriteriaConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirm(null);
          }}
          matchingCount={confirm.userIds.length}
          matchingUserIds={confirm.userIds}
          criteriaSummary={confirm.summary}
          targetAction={confirm.action}
          actionLabel={confirm.action === "accepted" ? "Accept" : "Waitlist"}
          currentCounts={statusCounts}
          projectedCounts={projected}
          decisionOrigin="team"
          allowRejected
          formatSuccess={(updated, failed) =>
            `${confirm.action === "accepted" ? "Accepted" : "Waitlisted"} ${updated} ${
              updated === 1 ? "person" : "people"
            } from ${confirm.teamCount} ${confirm.teamCount === 1 ? "team" : "teams"}${
              failed > 0 ? `. ${failed} failed.` : ""
            }`
          }
          onSuccess={() => {
            setConfirm(null);
            onSuccess?.();
          }}
        />
      )}
    </>
  );
}
