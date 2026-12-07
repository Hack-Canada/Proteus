"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TravelRow } from "@/data/reimbursements";
import PriorYearMark from "@/components/PriorYearMark";
import { DISTANCE_BANDS, cad, formatKm } from "@/lib/travel";

type Filters = {
  team: string;
  track: string;
  distance: string;
  decision: string;
  application: string;
  emailVerified: string;
};

const EMPTY: Filters = {
  team: "all",
  track: "all",
  distance: "all",
  decision: "all",
  application: "all",
  emailVerified: "all",
};

const FIELDS: {
  key: keyof Filters;
  label: string;
  options: { value: string; label: string }[];
}[] = [
  {
    key: "team",
    label: "Team",
    options: [
      { value: "all", label: "All" },
      { value: "team", label: "On a team" },
      { value: "solo", label: "No team" },
    ],
  },
  {
    key: "track",
    label: "App",
    options: [
      { value: "all", label: "All" },
      { value: "quick", label: "Quick Apps" },
      { value: "normal", label: "Normal Apps" },
    ],
  },
  {
    key: "distance",
    label: "Distance",
    options: [
      { value: "all", label: "All" },
      ...DISTANCE_BANDS.map((band) => ({ value: band.label, label: band.label })),
    ],
  },
  {
    key: "decision",
    label: "Decision",
    options: [
      { value: "all", label: "All" },
      { value: "pending", label: "Pending" },
      { value: "approved", label: "Approved" },
      { value: "rejected", label: "Rejected" },
    ],
  },
  {
    key: "application",
    label: "Application",
    options: [
      { value: "all", label: "All" },
      { value: "pending", label: "Pending" },
      { value: "accepted", label: "Accepted" },
      { value: "waitlisted", label: "Waitlisted" },
      { value: "rejected", label: "Rejected" },
    ],
  },
  {
    key: "emailVerified",
    label: "Email",
    options: [
      { value: "all", label: "All" },
      { value: "yes", label: "Verified" },
      { value: "no", label: "Not verified" },
    ],
  },
];

function matches(row: TravelRow, filters: Filters) {
  if (filters.team === "team" && !row.teamId) return false;
  if (filters.team === "solo" && row.teamId) return false;
  if (filters.track !== "all" && row.applicationType !== filters.track) return false;
  if (filters.distance !== "all" && row.band !== filters.distance) return false;
  if (filters.decision === "pending" && row.decision) return false;
  if (
    (filters.decision === "approved" || filters.decision === "rejected") &&
    row.decision !== filters.decision
  ) {
    return false;
  }
  if (filters.application !== "all" && row.applicationStatus !== filters.application) return false;
  if (filters.emailVerified === "yes" && !row.emailVerified) return false;
  if (filters.emailVerified === "no" && row.emailVerified) return false;
  return true;
}

export default function TravelRequests({ rows }: { rows: TravelRow[] }) {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const shown = useMemo(() => rows.filter((row) => matches(row, filters)), [rows, filters]);
  const active = Object.values(filters).some((value) => value !== "all");

  return (
    <section className="space-y-4 rounded-3xl border p-5 dark:border-white/[0.06]">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl">Travel requests</h2>
        <p className="text-sm text-muted-foreground">
          {shown.length === rows.length
            ? `${rows.length} ${rows.length === 1 ? "person" : "people"}`
            : `${shown.length} of ${rows.length} people`}
        </p>
      </div>

      <div className="space-y-3">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Filters</p>
        <div className="flex flex-wrap items-end gap-3">
          {FIELDS.map((field) => (
            <label key={field.key} className="flex min-w-36 flex-col gap-1">
              <span className="text-xs uppercase tracking-wide text-muted-foreground">
                {field.label}
              </span>
              <select
                value={filters[field.key]}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, [field.key]: event.target.value }))
                }
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground"
              >
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button
            type="button"
            disabled={!active}
            onClick={() => setFilters(EMPTY)}
            className="h-10 rounded-full border border-input px-4 text-sm font-medium hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Team</TableHead>
              <TableHead>From</TableHead>
              <TableHead>Distance</TableHead>
              <TableHead>Requested</TableHead>
              <TableHead>Decision</TableHead>
              <TableHead>Approved</TableHead>
              <TableHead>Application</TableHead>
              <TableHead>RSVP</TableHead>
              <TableHead>Check-in</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && (
              <TableRow>
                <TableCell colSpan={11} className="text-muted-foreground">
                  No one matches these filters.
                </TableCell>
              </TableRow>
            )}
            {shown.map((row) => (
              <TableRow key={row.userId}>
                <TableCell>
                  <span className="inline-flex items-center gap-1.5">
                    <Link
                      href={`/applications/${row.userId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline-offset-4 hover:underline"
                    >
                      {row.name}
                    </Link>
                    <PriorYearMark mark={row.priorMark} />
                  </span>
                </TableCell>
                <TableCell>
                  {row.teamId ? (
                    <Link href={`/teams/${row.teamId}`} className="underline-offset-4 hover:underline">
                      {row.teamName}
                    </Link>
                  ) : (
                    "Solo"
                  )}
                </TableCell>
                <TableCell title={row.travelFrom ?? undefined}>
                  {row.place?.label ?? row.travelFrom ?? "—"}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatKm(row.place?.km ?? null)}
                  <span className="block text-xs text-muted-foreground">{row.band}</span>
                </TableCell>
                <TableCell>{cad(row.requested)}</TableCell>
                <TableCell className="capitalize">{row.decision ?? "Pending"}</TableCell>
                <TableCell>
                  {row.decision === "approved" && row.approvedAmount != null
                    ? cad(row.approvedAmount)
                    : "—"}
                </TableCell>
                <TableCell className="capitalize">
                  {row.applicationStatus.replaceAll("_", " ")}
                </TableCell>
                <TableCell>{row.rsvp ? "Yes" : "No"}</TableCell>
                <TableCell>{row.checkedIn ? "Yes" : "No"}</TableCell>
                <TableCell>
                  <Link
                    href={`/reimbursements/review?userId=${row.userId}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {row.decision ? "Edit" : "Review"}
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
