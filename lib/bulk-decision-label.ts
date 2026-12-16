export type BulkDecisionOrigin = "criteria" | "selection";
export type BulkDecisionStatus = "accepted" | "rejected";

export function bulkDecisionCampaignName(
  origin: BulkDecisionOrigin,
  status: BulkDecisionStatus,
) {
  const verb = status === "accepted" ? "Accept" : "Reject";
  const how =
    origin === "criteria"
      ? "Bulk Decision by Criteria"
      : "Bulk Decision (selection)";
  return `${how} — ${verb}`;
}

export function bulkDecisionCreatedByLabel(audienceFilter: string) {
  try {
    const parsed = JSON.parse(audienceFilter) as { origin?: string };
    if (parsed.origin === "criteria") return "Bulk Decision by Criteria";
    if (parsed.origin === "selection") return "Bulk Decision (selection)";
  } catch {
    // Stored filter is not JSON. Fall through to the generic label.
  }
  return "Bulk Decision";
}

function selfCheck() {
  if (
    bulkDecisionCampaignName("criteria", "accepted") !==
    "Bulk Decision by Criteria — Accept"
  ) {
    throw new Error("bulk decision criteria name");
  }
  if (
    bulkDecisionCampaignName("selection", "rejected") !==
    "Bulk Decision (selection) — Reject"
  ) {
    throw new Error("bulk decision selection name");
  }
  if (
    bulkDecisionCreatedByLabel(
      JSON.stringify({ origin: "criteria", sessionId: "x" }),
    ) !== "Bulk Decision by Criteria"
  ) {
    throw new Error("bulk decision created-by label");
  }
}

selfCheck();
