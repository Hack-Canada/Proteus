"use client";

import { useState } from "react";

import { REVIEWS_PER_APP } from "@/lib/constants";
import { cn } from "@/lib/utils";

type ProgressRow = {
  reviewCount: number;
  count: number;
};

export default function ReviewCoverage({ progress }: { progress: ProgressRow[] }) {
  const rows = progress.map((row) => ({
    reviewCount: Number(row.reviewCount) || 0,
    count: Number(row.count) || 0,
  }));
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const maxCount = rows.reduce((max, row) => Math.max(max, row.reviewCount), 0);
  const options = Array.from({ length: Math.max(maxCount, 3) + 1 }, (_, n) => n);
  const [target, setTarget] = useState(
    options.includes(REVIEWS_PER_APP) ? REVIEWS_PER_APP : 1,
  );

  const covered = (n: number) =>
    rows.filter((row) => row.reviewCount >= n).reduce((sum, row) => sum + row.count, 0);
  const complete = covered(target);
  const short = total - complete;
  const pct = total > 0 ? ((complete / total) * 100).toFixed(1) : "0.0";

  return (
    <div className="rounded-lg border p-5">
      <p className="mb-2 text-sm font-semibold text-foreground">Review Coverage</p>
      <div className="mb-3 flex flex-wrap gap-1">
        {options.map((n) => {
          const optionPct = total > 0 ? Math.round((covered(n) / total) * 100) : 0;
          return (
            <button
              key={n}
              type="button"
              onClick={() => setTarget(n)}
              className={cn(
                "rounded-md px-2.5 py-0.5 text-xs tabular-nums transition-colors",
                target === n
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {n}+ {optionPct}%
            </button>
          );
        })}
      </div>
      <div className="mb-2 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-foreground">{pct}%</span>
        <span className="text-xs text-muted-foreground">
          of submitted apps have at least {target} review{target === 1 ? "" : "s"}
        </span>
      </div>
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{complete.toLocaleString()} complete</span>
        <span>{short.toLocaleString()} still short</span>
      </div>
    </div>
  );
}
