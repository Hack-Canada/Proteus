"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type SortDir = "asc" | "desc";
export type ColumnSort = { key: string; dir: SortDir };

function empty(value: unknown) {
  return value == null || value === "";
}

export function compareValues(a: unknown, b: unknown) {
  if (a instanceof Date || b instanceof Date) {
    const at = a instanceof Date ? a.getTime() : Date.parse(String(a));
    const bt = b instanceof Date ? b.getTime() : Date.parse(String(b));
    return at - bt;
  }
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function useSortedRows<T>(
  rows: T[],
  value: (row: T, key: string) => unknown,
) {
  const [sort, setSort] = useState<ColumnSort | null>(null);
  const sorted = !sort
    ? rows
    : [...rows].sort((a, b) => {
        const left = value(a, sort.key);
        const right = value(b, sort.key);
        if (empty(left) && empty(right)) return 0;
        if (empty(left)) return 1;
        if (empty(right)) return -1;
        const cmp = compareValues(left, right);
        return sort.dir === "asc" ? cmp : -cmp;
      });

  function toggle(key: string) {
    setSort((current) =>
      current?.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" },
    );
  }

  return { rows: sorted, sort, toggle };
}

export function SortableHead({
  label,
  column,
  sort,
  onSort,
  className,
}: {
  label: string;
  column: string;
  sort: ColumnSort | null;
  onSort: (key: string) => void;
  className?: string;
}) {
  const active = sort?.key === column;
  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          "inline-flex items-center gap-1 font-semibold",
          className?.includes("text-right") && "ml-auto",
          className?.includes("text-center") && "mx-auto",
        )}
      >
        {label}
        {active ? (
          sort.dir === "asc" ? (
            <ArrowUp className="size-3.5" />
          ) : (
            <ArrowDown className="size-3.5" />
          )
        ) : (
          <ArrowUpDown className="size-3.5 opacity-40" />
        )}
      </button>
    </TableHead>
  );
}

/** Sorts a server-paginated table by rewriting the sort and order query params. */
export function ServerSortHead({
  label,
  column,
  className,
  defaultColumn,
  defaultDir = "desc",
}: {
  label: string;
  column: string;
  className?: string;
  defaultColumn?: string;
  defaultDir?: SortDir;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const current = params.get("sort") ?? defaultColumn ?? "";
  const dir = (
    params.get("order") === "asc" || params.get("order") === "desc"
      ? params.get("order")
      : defaultDir
  ) as SortDir;
  const active = current === column;

  function onClick() {
    const next = new URLSearchParams(params.toString());
    next.set("sort", column);
    next.set("order", active && dir === "asc" ? "desc" : "asc");
    next.delete("page");
    router.push(`?${next.toString()}`);
  }

  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex items-center gap-1 font-semibold",
          className?.includes("text-right") && "ml-auto",
          className?.includes("text-center") && "mx-auto",
        )}
      >
        {label}
        {active ? (
          dir === "asc" ? (
            <ArrowUp className="size-3.5" />
          ) : (
            <ArrowDown className="size-3.5" />
          )
        ) : (
          <ArrowUpDown className="size-3.5 opacity-40" />
        )}
      </button>
    </TableHead>
  );
}

function selfCheck() {
  if (compareValues("b", "a") <= 0) throw new Error("text");
  if (compareValues(1, 10) >= 0) throw new Error("number");
  if (compareValues(new Date("2020-01-02"), new Date("2020-01-01")) <= 0) {
    throw new Error("date");
  }
}
selfCheck();
