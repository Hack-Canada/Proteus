"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Users,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";
import {
  CriteriaPreviewRequest,
  CriteriaPreviewResponse,
} from "@/app/api/criteria-preview/route";
import CriteriaConfirmDialog from "./CriteriaConfirmDialog";

interface CriteriaBulkActionProps {
  statusCounts: {
    pending: number;
    accepted: number;
    rejected: number;
    waitlisted: number;
  };
  onSuccess?: () => void;
}

type TargetAction = "accepted" | "rejected" | "waitlisted";

function numParam(value: string | null, fallback: number) {
  if (value == null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function CriteriaBulkAction({
  statusCounts,
  onSuccess,
}: CriteriaBulkActionProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const criteriaActive = searchParams.get("criteria") === "1";
  const verifiedParam = searchParams.get("verified");
  const [isOpen, setIsOpen] = useState(criteriaActive);
  const [isLoading, setIsLoading] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);

  // Filter state. A refresh keeps the table and the sliders on the same query.
  const [ratingRange, setRatingRange] = useState<[number, number]>([
    numParam(criteriaActive ? searchParams.get("minRating") : null, 0),
    numParam(criteriaActive ? searchParams.get("maxRating") : null, 10),
  ]);
  const [confidenceRange, setConfidenceRange] = useState<[number, number]>([
    numParam(criteriaActive ? searchParams.get("minConf") : null, 0),
    numParam(criteriaActive ? searchParams.get("maxConf") : null, 100),
  ]);
  const [minReviewCount, setMinReviewCount] = useState(
    numParam(criteriaActive ? searchParams.get("minReviews") : null, 3),
  );
  const [selectedStatuses, setSelectedStatuses] = useState<
    ("pending" | "waitlisted")[]
  >(() => {
    if (!criteriaActive) return ["pending"];
    return (searchParams.get("decisionStatus") ?? "pending")
      .split(",")
      .filter(
        (status): status is "pending" | "waitlisted" =>
          status === "pending" || status === "waitlisted",
      );
  });
  const [targetAction, setTargetAction] = useState<TargetAction>("accepted");
  const [emailVerified, setEmailVerified] = useState<"all" | "yes" | "no">(
    verifiedParam === "yes" || verifiedParam === "no" ? verifiedParam : "all",
  );

  // Preview state
  const [previewData, setPreviewData] =
    useState<CriteriaPreviewResponse | null>(null);

  const fetchPreview = useCallback(async () => {
    if (selectedStatuses.length === 0) {
      setPreviewData(null);
      return;
    }

    setIsLoading(true);
    try {
      const payload: CriteriaPreviewRequest = {
        minRating: ratingRange[0],
        maxRating: ratingRange[1],
        minConfidence: confidenceRange[0],
        maxConfidence: confidenceRange[1],
        minReviewCount,
        currentStatuses: selectedStatuses,
        targetAction,
        ...(emailVerified === "all" ? {} : { emailVerified }),
      };

      const res = await fetch("/api/criteria-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success && data.data) {
        setPreviewData(data.data);
      }
    } catch (error) {
      console.error("Failed to fetch preview:", error);
    } finally {
      setIsLoading(false);
    }
  }, [
    ratingRange,
    confidenceRange,
    minReviewCount,
    selectedStatuses,
    targetAction,
    emailVerified,
  ]);

  // Debounced preview, and the same filters on the decisions table.
  useEffect(() => {
    if (!isOpen) return;

    const timeoutId = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("criteria", "1");
      params.set("minRating", String(ratingRange[0]));
      params.set("maxRating", String(ratingRange[1]));
      params.set("minConf", String(confidenceRange[0]));
      params.set("maxConf", String(confidenceRange[1]));
      params.set("minReviews", String(minReviewCount));
      params.set("decisionStatus", selectedStatuses.join(","));
      if (emailVerified === "all") params.delete("verified");
      else params.set("verified", emailVerified);
      params.delete("page");
      const current = new URLSearchParams(searchParams.toString());
      current.delete("page");
      if (params.toString() !== current.toString()) {
        router.replace(`?${params.toString()}`, { scroll: false });
      }
      if (selectedStatuses.length > 0) fetchPreview();
      else setPreviewData(null);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [
    isOpen,
    ratingRange,
    confidenceRange,
    minReviewCount,
    selectedStatuses,
    emailVerified,
    fetchPreview,
    router,
    searchParams,
  ]);

  const setOpen = (open: boolean) => {
    setIsOpen(open);
    if (open) return;
    const params = new URLSearchParams(searchParams.toString());
    for (const key of [
      "criteria",
      "minRating",
      "maxRating",
      "minConf",
      "maxConf",
      "minReviews",
      "decisionStatus",
    ]) {
      params.delete(key);
    }
    params.delete("page");
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const handleStatusToggle = (status: "pending" | "waitlisted") => {
    setSelectedStatuses((prev) =>
      prev.includes(status)
        ? prev.filter((s) => s !== status)
        : [...prev, status]
    );
  };

  const getCriteriaSummary = () => {
    const parts: string[] = [];
    parts.push(`Normalized rating ${ratingRange[0].toFixed(1)}-${ratingRange[1].toFixed(1)}`);
    parts.push(`Confidence ${confidenceRange[0]}%-${confidenceRange[1]}%`);
    parts.push(`Min ${minReviewCount} reviews`);
    parts.push(`Status: ${selectedStatuses.join(", ")}`);
    if (emailVerified === "yes") parts.push("Email verified");
    if (emailVerified === "no") parts.push("Email not verified");
    return parts.join(", ");
  };

  const getActionLabel = (action: TargetAction) => {
    switch (action) {
      case "accepted":
        return "Accept";
      case "rejected":
        return "Reject";
      case "waitlisted":
        return "Waitlist";
    }
  };

  return (
    <>
      <Collapsible open={isOpen} onOpenChange={setOpen}>
        <Card>
          <CollapsibleTrigger asChild>
            <CardHeader className="cursor-pointer transition-colors hover:bg-muted/50">
              <CardTitle className="flex items-center justify-between text-base">
                <span>Bulk Decision by Criteria</span>
                {isOpen ? (
                  <ChevronUp className="size-5" />
                ) : (
                  <ChevronDown className="size-5" />
                )}
              </CardTitle>
            </CardHeader>
          </CollapsibleTrigger>

          <CollapsibleContent>
            <CardContent className="space-y-6 pt-0">
              {/* Filter Controls */}
              <div className="grid gap-6 md:grid-cols-2">
                {/* Normalized Rating Range */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium">
                    Normalized Rating Range
                  </Label>
                  <div className="space-y-2">
                    <Slider
                      value={ratingRange}
                      onValueChange={(value) =>
                        setRatingRange(value as [number, number])
                      }
                      min={0}
                      max={10}
                      step={0.5}
                      className="w-full"
                    />
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>{ratingRange[0].toFixed(1)}</span>
                      <span>{ratingRange[1].toFixed(1)}</span>
                    </div>
                  </div>
                </div>

                {/* Confidence Range */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium">
                    Confidence Range (%)
                  </Label>
                  <div className="space-y-2">
                    <Slider
                      value={confidenceRange}
                      onValueChange={(value) =>
                        setConfidenceRange(value as [number, number])
                      }
                      min={0}
                      max={100}
                      step={5}
                      className="w-full"
                    />
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>{confidenceRange[0]}%</span>
                      <span>{confidenceRange[1]}%</span>
                    </div>
                  </div>
                </div>

                {/* Min Review Count */}
                <div className="space-y-3">
                  <Label htmlFor="minReviewCount" className="text-sm font-medium">
                    Minimum Review Count
                  </Label>
                  <Input
                    id="minReviewCount"
                    type="number"
                    min={0}
                    max={20}
                    value={minReviewCount}
                    onChange={(e) =>
                      setMinReviewCount(parseInt(e.target.value) || 0)
                    }
                    className="w-full"
                  />
                </div>

                {/* Current Status Filter */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium">
                    Current Status (eligible for change)
                  </Label>
                  <div className="flex flex-wrap gap-4">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="status-pending"
                        checked={selectedStatuses.includes("pending")}
                        onCheckedChange={() => handleStatusToggle("pending")}
                      />
                      <Label
                        htmlFor="status-pending"
                        className="cursor-pointer text-sm"
                      >
                        Pending ({statusCounts.pending})
                      </Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="status-waitlisted"
                        checked={selectedStatuses.includes("waitlisted")}
                        onCheckedChange={() => handleStatusToggle("waitlisted")}
                      />
                      <Label
                        htmlFor="status-waitlisted"
                        className="cursor-pointer text-sm"
                      >
                        Waitlisted ({statusCounts.waitlisted})
                      </Label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <Label className="text-sm font-medium">Email verified</Label>
                <Select
                  value={emailVerified}
                  onValueChange={(value) =>
                    setEmailVerified(value as "all" | "yes" | "no")
                  }
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any</SelectItem>
                    <SelectItem value="yes">Verified</SelectItem>
                    <SelectItem value="no">Not verified</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Action Selector */}
              <div className="space-y-3">
                <Label className="text-sm font-medium">Target Action</Label>
                <Select
                  value={targetAction}
                  onValueChange={(v) => setTargetAction(v as TargetAction)}
                >
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="accepted">Accept</SelectItem>
                    <SelectItem value="rejected">Reject</SelectItem>
                    <SelectItem value="waitlisted">Waitlist</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Live Preview Section */}
              <div className="rounded-lg border bg-muted/30 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Users className="size-4" />
                  <span className="font-medium">Preview</span>
                  {isLoading && <Loader2 className="size-4 animate-spin" />}
                </div>

                {selectedStatuses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Please select at least one status to filter by.
                  </p>
                ) : previewData ? (
                  <div className="space-y-3">
                    <p className="text-lg font-semibold">
                      {previewData.matchingCount} applications match your
                      criteria
                    </p>

                    {previewData.matchingCount > 100 && (
                      <div className="flex items-center gap-2 rounded-md bg-yellow-100 p-3 text-sm text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200">
                        <AlertTriangle className="size-4 flex-shrink-0" />
                        <span>
                          More than 100 applications match. The API processes up
                          to 100 at a time. Consider narrowing your criteria.
                        </span>
                      </div>
                    )}

                    {previewData.preview.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-muted-foreground">
                          Sample matches:
                        </p>
                        <ul className="space-y-1 text-sm">
                          {previewData.preview.map((app, i) => (
                            <li key={i} className="text-muted-foreground">
                              {app.firstName} {app.lastName} ({app.email})
                            </li>
                          ))}
                          {previewData.matchingCount > 5 && (
                            <li className="text-muted-foreground">
                              ...and {previewData.matchingCount - 5} more
                            </li>
                          )}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Loading preview...
                  </p>
                )}
              </div>

              {/* Action Button */}
              <div className="flex justify-end">
                <Button
                  onClick={() => setShowConfirmDialog(true)}
                  disabled={
                    !previewData ||
                    previewData.matchingCount === 0 ||
                    selectedStatuses.length === 0
                  }
                  className={cn(
                    targetAction === "rejected" && "bg-red-600 hover:bg-red-700",
                    targetAction === "accepted" &&
                      "bg-green-600 hover:bg-green-700",
                    targetAction === "waitlisted" &&
                      "bg-yellow-600 hover:bg-yellow-700"
                  )}
                >
                  Review Selection ({previewData?.matchingCount ?? 0}{" "}
                  applications)
                </Button>
              </div>
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      {/* Confirmation Dialog */}
      {previewData && (
        <CriteriaConfirmDialog
          open={showConfirmDialog}
          onOpenChange={setShowConfirmDialog}
          matchingCount={previewData.matchingCount}
          matchingUserIds={previewData.matchingUserIds}
          criteriaSummary={getCriteriaSummary()}
          targetAction={targetAction}
          actionLabel={getActionLabel(targetAction)}
          currentCounts={previewData.currentCounts}
          projectedCounts={previewData.projectedCounts}
          onSuccess={() => {
            setPreviewData(null);
            onSuccess?.();
          }}
        />
      )}
    </>
  );
}
