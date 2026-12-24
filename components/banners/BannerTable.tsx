"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import BannerFormDialog from "./BannerFormDialog";
import type { Banner } from "@/lib/db/schema";
import { formatBannerAudience } from "@/lib/validations/banner";
import { cn } from "@/lib/utils";
import { SortableHead, useSortedRows } from "@/components/ui/column-sort";

const typeBadgeColors: Record<string, string> = {
  info: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  warning:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  success:
    "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  error: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
};

function formatDate(date: Date | string | null) {
  if (!date) return "—";
  return new Date(date).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Toronto",
  });
}

function getStatus(banner: Banner): { label: string; className: string } {
  const now = new Date();
  if (banner.expiresAt && new Date(banner.expiresAt) < now) {
    return {
      label: "Expired",
      className:
        "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-300",
    };
  }
  if (banner.isActive) {
    return {
      label: "Active",
      className:
        "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
    };
  }
  return {
    label: "Inactive",
    className:
      "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-300",
  };
}

interface BannerTableProps {
  banners: Banner[];
}

export default function BannerTable({ banners }: BannerTableProps) {
  const router = useRouter();
  const [editBanner, setEditBanner] = useState<Banner | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Banner | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const sorted = useSortedRows(banners, (banner, key) => {
    switch (key) {
      case "type":
        return banner.type;
      case "message":
        return banner.message;
      case "link":
        return banner.linkUrl;
      case "audience":
        return formatBannerAudience(banner.audience);
      case "status":
        return getStatus(banner).label;
      case "expires":
        return banner.expiresAt ? new Date(banner.expiresAt) : null;
      default:
        return null;
    }
  });

  async function handleDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);

    try {
      const res = await fetch(`/api/banners/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (data.success) {
        toast.success(data.message);
        router.refresh();
      } else {
        toast.error(data.message || "Failed to delete banner");
      }
    } catch {
      toast.error("An error occurred while deleting the banner");
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Showing {sorted.rows.length} banner{sorted.rows.length !== 1 && "s"}
        </p>
        <Button onClick={() => setShowCreateDialog(true)}>Add Banner</Button>
      </div>

      <div className="rounded-xl border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead label="Type" column="type" sort={sorted.sort} onSort={sorted.toggle} />
              <SortableHead label="Message" column="message" sort={sorted.sort} onSort={sorted.toggle} className="max-w-md" />
              <SortableHead label="Link" column="link" sort={sorted.sort} onSort={sorted.toggle} />
              <SortableHead label="Audience" column="audience" sort={sorted.sort} onSort={sorted.toggle} />
              <SortableHead label="Status" column="status" sort={sorted.sort} onSort={sorted.toggle} />
              <SortableHead label="Expires" column="expires" sort={sorted.sort} onSort={sorted.toggle} />
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-12 text-center text-muted-foreground"
                >
                  No banners found. Create your first banner to get started.
                </TableCell>
              </TableRow>
            ) : (
              sorted.rows.map((banner) => {
                const status = getStatus(banner);
                return (
                  <TableRow key={banner.id}>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
                          typeBadgeColors[banner.type] ||
                            "bg-muted text-muted-foreground",
                        )}
                      >
                        {banner.type}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-md">
                      <p className="line-clamp-2 text-sm">{banner.message}</p>
                    </TableCell>
                    <TableCell>
                      {banner.linkUrl ? (
                        <a
                          href={banner.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {banner.linkText || "Link"}
                          <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[14rem] text-sm text-muted-foreground">
                      {formatBannerAudience(banner.audience)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-block rounded-full px-2.5 py-0.5 text-xs font-medium",
                          status.className,
                        )}
                      >
                        {status.label}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDate(banner.expiresAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setEditBanner(banner)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(banner)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <BannerFormDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
      />

      <BannerFormDialog
        open={!!editBanner}
        onOpenChange={(open) => {
          if (!open) setEditBanner(null);
        }}
        banner={editBanner ?? undefined}
      />

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Banner</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this banner? This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md bg-muted p-3 text-sm">
            {deleteTarget?.message}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
