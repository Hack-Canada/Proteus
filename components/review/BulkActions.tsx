"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

type Props = {
  selectedIds: string[];
  onClear: () => void;
};

const BulkActions = ({ selectedIds, onClear }: Props) => {
  const [status, setStatus] = useState<string>("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (selectedIds.length === 0) return null;

  const handleBulkUpdate = () => {
    if (!status) {
      toast.error("Please select a status.");
      return;
    }

    startTransition(async () => {
      try {
        const batches: string[][] = [];
        for (let i = 0; i < selectedIds.length; i += 100) {
          batches.push(selectedIds.slice(i, i + 100));
        }
        const decisionSessionId = crypto.randomUUID();
        let totalSuccess = 0;
        let totalFail = 0;
        let lastMessage = "";

        for (let i = 0; i < batches.length; i++) {
          const res = await fetch("/api/bulk-update-status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userIds: batches[i],
              status,
              decisionSessionId,
              decisionOrigin: "selection",
              sessionComplete: i === batches.length - 1,
            }),
          });
          const data = await res.json();
          if (data.success && data.data) {
            totalSuccess += data.data.successCount || 0;
            totalFail += data.data.failCount || 0;
            lastMessage = data.message || lastMessage;
          } else {
            toast.error(data.message || "Failed to perform bulk update.");
            return;
          }
        }

        toast.success(
          batches.length === 1
            ? lastMessage
            : `Bulk update complete. ${totalSuccess} updated successfully${totalFail > 0 ? `, ${totalFail} email(s) failed` : ""}.`,
        );
        onClear();
        router.refresh();
      } catch {
        toast.error("Failed to perform bulk update.");
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4 shadow-sm">
      <span className="text-sm font-medium">
        {selectedIds.length} selected
      </span>

      <Select value={status} onValueChange={setStatus}>
        <SelectTrigger className="w-[160px]">
          <SelectValue placeholder="Set status..." />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="accepted">Accept</SelectItem>
          <SelectItem value="rejected">Reject</SelectItem>
          <SelectItem value="waitlisted">Waitlist</SelectItem>
        </SelectContent>
      </Select>

      <Button
        onClick={handleBulkUpdate}
        disabled={isPending || !status}
        size="sm"
      >
        {isPending ? (
          <Loader2 className="mr-2 size-4 animate-spin" />
        ) : null}
        Apply
      </Button>

      <Button variant="ghost" size="sm" onClick={onClear}>
        Clear
      </Button>
    </div>
  );
};

export default BulkActions;
