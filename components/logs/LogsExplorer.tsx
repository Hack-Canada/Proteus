"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { RESULTS_PER_PAGE } from "@/lib/constants";
import type { LogFlags } from "@/data/logs-page";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils";
import { ActionBadge } from "./ActionBadge";
import { prettyStored, readValueDiff } from "./diff-values";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type LogRow = {
  id: string;
  createdAt: string;
  action: string;
  entityType: string;
  entityId: string;
  previousValue: string | null;
  newValue: string | null;
  metadata: string | null;
  userId: string;
  user: { id: string; name: string | null; email: string | null } | null;
};

const FLAGS: { key: string; label: string; countKey: keyof LogFlags }[] = [
  { key: "failed-logins", label: "Failed logins", countKey: "failedLogins" },
  { key: "unauthorized", label: "Unauthorized", countKey: "unauthorizedAttempts" },
  { key: "role-escalations", label: "Role changes to admin", countKey: "roleEscalations" },
  { key: "bulk-updates", label: "Bulk updates", countKey: "bulkUpdates" },
  { key: "errors", label: "Other errors", countKey: "errors" },
];

function entityLabel(type: string) {
  const spaced = type
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function entityHref(type: string, id: string) {
  if (type === "hackerApplication") return `/applications/${id}`;
  if (type === "user") return `/users/${id}`;
  return null;
}

function kindLabel(kind: "added" | "removed" | "changed") {
  if (kind === "added") return "Added";
  if (kind === "removed") return "Removed";
  return "Changed";
}

export function LogsExplorer({
  logs,
  entityTypes,
  flags,
  totalLogs,
  start,
}: {
  logs: LogRow[];
  entityTypes: string[];
  flags: LogFlags;
  totalLogs: number;
  start: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pendingFocus = useRef<string | null>(null);
  const [query, setQuery] = useState(searchParams.get("search") ?? "");

  const selectedId = searchParams.get("selected");
  const selected = logs.find((log) => log.id === selectedId) ?? logs[0];
  const page = Number(searchParams.get("page") ?? "1");
  const perPage = Number(searchParams.get("perPage") ?? RESULTS_PER_PAGE);
  const lastPage = Math.max(1, Math.ceil(totalLogs / perPage));
  const activeFlag = searchParams.get("flag");

  useEffect(() => {
    setQuery(searchParams.get("search") ?? "");
  }, [searchParams]);

  useEffect(() => {
    if (!pendingFocus.current) return;
    document.getElementById(`log-${pendingFocus.current}`)?.focus();
    pendingFocus.current = null;
  }, [selected?.id]);

  const pushParams = (mutate: (params: URLSearchParams) => void) => {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    const next = params.toString();
    router.push(next ? `/logs?${next}` : "/logs", { scroll: false });
  };

  const updateFilter = (key: string, value: string) => {
    pushParams((params) => {
      if (value && value !== "all") params.set(key, value);
      else params.delete(key);
      params.set("page", "1");
      params.delete("selected");
    });
  };

  const select = (id: string, focus = false) => {
    if (focus) pendingFocus.current = id;
    pushParams((params) => {
      params.set("selected", id);
    });
  };

  const goToPage = (next: number) => {
    pushParams((params) => {
      params.set("page", String(next));
      params.delete("selected");
    });
  };

  const onListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!selected) return;
    event.preventDefault();
    const index = logs.findIndex((log) => log.id === selected.id);
    const next =
      event.key === "ArrowDown"
        ? Math.min(index + 1, logs.length - 1)
        : Math.max(index - 1, 0);
    select(logs[next].id, true);
  };

  const hasFilters =
    searchParams.get("action") ||
    searchParams.get("entityType") ||
    searchParams.get("fromDate") ||
    searchParams.get("toDate") ||
    searchParams.get("search") ||
    searchParams.get("flag");

  const diff = selected
    ? readValueDiff(selected.previousValue, selected.newValue)
    : null;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
      <div className="flex flex-wrap gap-2" aria-label="Flagged activity">
        {FLAGS.map((flag) => {
          const count = flags[flag.countKey];
          const pressed = activeFlag === flag.key;
          return (
            <button
              key={flag.key}
              type="button"
              aria-pressed={pressed}
              onClick={() => updateFilter("flag", pressed ? "" : flag.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                pressed
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-muted",
              )}
            >
              <span>{flag.label}</span>
              <span className="tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>
        <p className="text-sm text-muted-foreground">
          Counts cover the whole log, not the current filters.
        </p>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 lg:sticky lg:top-4 lg:max-h-[calc(100svh-2rem)]">
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              updateFilter("search", query.trim());
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="log-search">Search</Label>
              <Input
                id="log-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name, email, record, or stored text"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="log-action">Action</Label>
                <Select
                  value={searchParams.get("action") ?? "all"}
                  onValueChange={(value) => updateFilter("action", value)}
                >
                  <SelectTrigger id="log-action">
                    <SelectValue placeholder="Action" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="create">Create</SelectItem>
                    <SelectItem value="update">Update</SelectItem>
                    <SelectItem value="delete">Delete</SelectItem>
                    <SelectItem value="view">View</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-record">Record</Label>
                <Select
                  value={searchParams.get("entityType") ?? "all"}
                  onValueChange={(value) => updateFilter("entityType", value)}
                >
                  <SelectTrigger id="log-record">
                    <SelectValue placeholder="Record" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {entityTypes.map((type) => (
                      <SelectItem key={type} value={type}>
                        {entityLabel(type)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-from">From</Label>
                <Input
                  id="log-from"
                  type="date"
                  value={searchParams.get("fromDate") ?? ""}
                  onChange={(event) => updateFilter("fromDate", event.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-to">To</Label>
                <Input
                  id="log-to"
                  type="date"
                  value={searchParams.get("toDate") ?? ""}
                  onChange={(event) => updateFilter("toDate", event.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded-full bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Search
              </button>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => router.push("/logs", { scroll: false })}
                  className="text-sm text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Clear filters
                </button>
              )}
            </div>
          </form>

          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Events</h2>
            <p className="text-sm tabular-nums text-muted-foreground">
              {totalLogs === 0
                ? "None"
                : `${start + 1}–${start + logs.length} of ${totalLogs}`}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Up and down move through this page of events.
          </p>

          {logs.length === 0 ? (
            <p className="text-sm text-foreground">No events match.</p>
          ) : (
            <div
              role="listbox"
              aria-label="Events"
              aria-activedescendant={selected ? `log-${selected.id}` : undefined}
              onKeyDown={onListKeyDown}
              className="space-y-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-color:hsl(var(--border))_transparent]"
            >
              {logs.map((log) => {
                const isSelected = selected?.id === log.id;
                const name = log.user?.name || log.userId;
                return (
                  <button
                    key={log.id}
                    id={`log-${log.id}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => select(log.id)}
                    className={cn(
                      "w-full rounded-lg px-3 py-2.5 text-left",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                    )}
                  >
                    <span className="block truncate text-sm font-medium">{name}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2">
                      <ActionBadge action={log.action} />
                      <span className={cn("text-xs", isSelected ? "text-accent-foreground" : "text-muted-foreground")}>
                        {entityLabel(log.entityType)}
                      </span>
                    </span>
                    <span className={cn("mt-1 block text-xs tabular-nums", isSelected ? "text-accent-foreground" : "text-muted-foreground")}>
                      {formatDate(log.createdAt)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {totalLogs > perPage && (
            <div className="grid grid-cols-3 items-center text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
                className="w-fit rounded-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground"
              >
                Previous
              </button>
              <p className="text-center tabular-nums">
                {page} / {lastPage}
              </p>
              <button
                type="button"
                disabled={page >= lastPage}
                onClick={() => goToPage(page + 1)}
                className="ml-auto w-fit rounded-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground"
              >
                Next
              </button>
            </div>
          )}
        </div>

        <article aria-live="polite" className="min-w-0">
          {!selected || !diff ? (
            <p className="text-foreground">Select an event to see what changed.</p>
          ) : (
            <div
              key={selected.id}
              className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
            >
              <EventDetail log={selected} />
            </div>
          )}
        </article>
      </div>
    </div>
  );
}

function EventDetail({ log }: { log: LogRow }) {
  const diff = readValueDiff(log.previousValue, log.newValue);
  const href = entityHref(log.entityType, log.entityId);
  const name = log.user?.name || log.userId;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <ActionBadge action={log.action} />
          <h2 className="text-2xl font-semibold tracking-tight">
            {entityLabel(log.entityType)}
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          {log.user ? (
            <Link href={`/users/${log.user.id}`} className="text-foreground underline-offset-4 hover:underline">
              {name}
            </Link>
          ) : (
            <span className="text-foreground">{name}</span>
          )}
          {log.user?.email ? ` · ${log.user.email}` : null}
          <span> · </span>
          <time dateTime={log.createdAt} className="tabular-nums text-foreground">
            {formatDate(log.createdAt)}
          </time>
        </p>
        <p className="break-all font-mono text-xs text-muted-foreground">
          {href ? (
            <Link
              href={href}
              target={log.entityType === "hackerApplication" ? "_blank" : undefined}
              rel={log.entityType === "hackerApplication" ? "noopener noreferrer" : undefined}
              className="text-primary underline-offset-4 hover:underline"
            >
              {log.entityId}
            </Link>
          ) : (
            log.entityId
          )}
        </p>
      </header>

      <section className="space-y-3" aria-label="What changed">
        <h3 className="text-lg font-semibold">What changed</h3>
        {diff.unparsed ? (
          <p className="max-w-[65ch] text-sm text-foreground">
            This event stores text that is not JSON, so it cannot be read field by field. The stored text is below.
          </p>
        ) : diff.changes.length === 0 ? (
          <p className="max-w-[65ch] text-sm text-foreground">
            {log.previousValue == null && log.newValue == null
              ? "No previous or new value was recorded."
              : "No field differs between the previous value and the new value."}
          </p>
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {diff.changes.map((change) => (
              <div
                key={change.key}
                className="grid gap-3 py-3 sm:grid-cols-[minmax(7rem,11rem)_1fr_1fr]"
              >
                <div>
                  <p className="text-sm font-medium">{change.key}</p>
                  <p className="text-xs text-muted-foreground">{kindLabel(change.kind)}</p>
                </div>
                <ValueCell label="Before" value={change.before} />
                <ValueCell label="After" value={change.after} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2" aria-label="Stored values">
        <StoredBlock label="Previous value" raw={log.previousValue} />
        <StoredBlock label="New value" raw={log.newValue} />
        <StoredBlock label="Metadata" raw={log.metadata} />
      </section>
    </div>
  );
}

function ValueCell({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 whitespace-pre-wrap break-words font-mono text-sm text-foreground">
        {value ?? "—"}
      </p>
    </div>
  );
}

function StoredBlock({ label, raw }: { label: string; raw: string | null }) {
  return (
    <details className="rounded-lg border bg-card">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {label}
      </summary>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-t px-3 py-3 font-mono text-xs text-foreground [scrollbar-color:hsl(var(--border))_transparent]">
        {prettyStored(raw)}
      </pre>
    </details>
  );
}
