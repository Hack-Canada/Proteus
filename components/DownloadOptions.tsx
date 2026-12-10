"use client";

import { useState, useTransition } from "react";
import { Button } from "./ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { toast } from "sonner";
import { getDownloadableFile } from "@/acceptance-scripts/actions/download-file";
import { saveAs } from "file-saver";
import { cn } from "@/lib/utils";

type Props = {
  entity: "users" | "applications";
  className?: string;
};

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "pending", label: "Pending" },
  { value: "waitlisted", label: "Waitlisted" },
  { value: "cancelled", label: "Cancelled" },
];

const DownloadOptions = ({ entity, className }: Props) => {
  const [isPending, startTransition] = useTransition();
  const [filter, setFilter] = useState("all");
  const [emailVerified, setEmailVerified] = useState("all");
  const [decisionEmail, setDecisionEmail] = useState("all");
  const applications = entity === "applications";

  const handleDownload = (fileType: "csv" | "json") => {
    startTransition(async () => {
      try {
        const data = await getDownloadableFile(
          entity,
          filter,
          applications ? undefined : emailVerified,
          applications ? decisionEmail : undefined,
        );
        if (!data || !Array.isArray(data) || data.length === 0) {
          toast.error(`No ${entity} data available to download.`);
          return;
        }
        if (fileType === "csv") {
          const csvData = convertArrayToCSV(data);
          const blob = new Blob([csvData], { type: "text/csv" });
          const filename = downloadName(
            entity,
            filter,
            applications ? decisionEmail : emailVerified,
            "csv",
          );
          saveAs(blob, filename);
        } else if (fileType === "json") {
          const jsonData = JSON.stringify(data, null, 2);
          const blob = new Blob([jsonData], {
            type: "application/json;charset=utf-8;",
          });
          const filename = downloadName(
            entity,
            filter,
            applications ? decisionEmail : emailVerified,
            "json",
          );
          saveAs(blob, filename);
        }
      } catch (error) {
        toast.error("Something went wrong. Failed to download file.");
      }
    });
  };

  return (
    <div
      className={cn(
        "h-fit w-fit rounded-xl border bg-card p-6 shadow-sm transition-all duration-200 hover:shadow-md max-md:w-full",
        className,
      )}
    >
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-foreground">
          Download Options
        </h3>
        <p className="text-sm text-muted-foreground">
          Export {entity} data. Optionally filter by status and{" "}
          {applications ? "whether the decision email was sent" : "email verification"}{" "}
          before downloading.
        </p>
      </div>

      <div className="mt-4 space-y-3">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {applications ? (
          <Select value={decisionEmail} onValueChange={setDecisionEmail}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Decision email" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Decision email: any</SelectItem>
              <SelectItem value="yes">Decision email: sent</SelectItem>
              <SelectItem value="no">Decision email: not sent</SelectItem>
            </SelectContent>
          </Select>
        ) : (
          <Select value={emailVerified} onValueChange={setEmailVerified}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Email verified" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Email: any</SelectItem>
              <SelectItem value="yes">Email: verified</SelectItem>
              <SelectItem value="no">Email: not verified</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Button
          disabled={isPending}
          variant="outline"
          className="flex-1 bg-background transition-all duration-200 hover:bg-muted"
          onClick={() => handleDownload("csv")}
        >
          Download CSV
        </Button>
        <Button
          disabled={isPending}
          className="flex-1 transition-all duration-200"
          onClick={() => handleDownload("json")}
        >
          Download JSON
        </Button>
      </div>
    </div>
  );
};
export default DownloadOptions;

function downloadName(
  entity: string,
  filter: string,
  extra: string,
  ext: "csv" | "json",
) {
  const parts = [entity];
  if (filter !== "all") parts.push(filter);
  if (entity === "applications") {
    if (extra === "yes") parts.push("emailed");
    if (extra === "no") parts.push("not-emailed");
  } else {
    if (extra === "yes") parts.push("verified");
    if (extra === "no") parts.push("unverified");
  }
  if (parts.length === 1) return `${entity}data.${ext}`;
  return `${parts.join("-")}.${ext}`;
}

const convertArrayToCSV = (userList: any[]) => {
  if (!userList.length) return "";

  const keys = Object.keys(userList[0]);

  const csv = [
    keys.join(","),
    ...userList.map((row: any) =>
      keys
        .map((key: any) => {
          const value =
            row[key] !== null && row[key] !== undefined
              ? row[key].toString()
              : "";
          return `"${value.replace(/"/g, '""')}"`;
        })
        .join(","),
    ),
  ].join("\n");

  return csv;
};
