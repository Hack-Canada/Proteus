"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Copy } from "lucide-react";
import { RESULTS_PER_PAGE } from "@/lib/constants";
import type { LogFlags } from "@/data/logs-page";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils";
import {
  PERSON_ENTITY_TYPES,
  eventHeadline,
  humanizeKey,
  prettyStored,
  readMeta,
  readValueDiff,
  tableValue,
} from "./diff-values";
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
  subject: { id: string; name: string | null; email: string | null } | null;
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
  return humanizeKey(type);
}

function entityHref(type: string, id: string) {
  if (type === "hackerApplication") return `/applications/${id}`;
  if (type === "user" || type === "travelReimbursement" || type === "session") {
    return `/users/${id}`;
  }
  return null;
}

function whoName(log: LogRow) {
  return log.user?.name || log.userId;
}

function storyOf(log: LogRow) {
  const read = readValueDiff(log.previousValue, log.newValue);
  const meta = readMeta(log.metadata);
  return {
    read,
    meta,
    headline: eventHeadline(read.changes, read.unparsed, meta, entityLabel(log.entityType)),
  };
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

  const hasFilters = Boolean(
    searchParams.get("action") ||
      searchParams.get("entityType") ||
      searchParams.get("fromDate") ||
      searchParams.get("toDate") ||
      searchParams.get("search") ||
      searchParams.get("flag"),
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2" aria-label="Flags for the whole log">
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
                "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                pressed
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-muted",
              )}
            >
              {flag.label}
              <span className="tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      <form
        className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1.4fr)_repeat(4,minmax(8rem,0.7fr))_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          updateFilter("search", query.trim());
        }}
      >
        <div className="space-y-1 sm:col-span-2 lg:col-span-1">
          <Label htmlFor="log-search">Search</Label>
          <Input
            id="log-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, email, or stored text"
          />
        </div>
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
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="rounded-full bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Search
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={() => router.push("/logs", { scroll: false })}
              className="text-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Clear
            </button>
          )}
        </div>
      </form>

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 lg:sticky lg:top-4 lg:max-h-[calc(100svh-2rem)]">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Events</h2>
            <p className="text-sm tabular-nums text-muted-foreground">
              {totalLogs === 0 ? "None" : `${start + 1}–${start + logs.length} of ${totalLogs}`}
            </p>
          </div>
          {logs.length === 0 ? (
            <p className="text-sm">
              No events match.
              {hasFilters ? " Clear the filters to see the full log." : ""}
            </p>
          ) : (
            <div
              role="listbox"
              aria-label="Events. Up and down move through this page."
              aria-activedescendant={selected ? `log-${selected.id}` : undefined}
              onKeyDown={onListKeyDown}
              className="space-y-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-color:hsl(var(--border))_transparent]"
            >
              {logs.map((log) => {
                const isSelected = selected?.id === log.id;
                const { headline } = storyOf(log);
                const actor = whoName(log);
                const subject = log.subject?.name;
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
                    <span className="block text-sm font-medium leading-snug">{headline}</span>
                    <span
                      className={cn(
                        "mt-1 block truncate text-xs",
                        isSelected ? "text-accent-foreground" : "text-muted-foreground",
                      )}
                    >
                      {actor}
                      {subject && subject !== actor ? ` for ${subject}` : ""}
                      {" · "}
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
          {selected ? (
            <div
              key={selected.id}
              className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
            >
              <EventDetail log={selected} />
            </div>
          ) : (
            <p>Select an event to see what changed.</p>
          )}
        </article>
      </div>
    </div>
  );
}

function EventDetail({ log }: { log: LogRow }) {
  const { read, meta, headline } = storyOf(log);
  const actor = whoName(log);
  const person = log.subject;
  const href = entityHref(log.entityType, log.entityId);
  const showFor = person && person.name !== actor;

  return (
    <div className="space-y-8">
      <header className="max-w-[65ch] space-y-3">
        <h2 className="text-2xl font-semibold leading-snug tracking-tight">{headline}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {entityLabel(log.entityType)}
          {" · "}
          {log.user ? (
            <Link href={`/users/${log.user.id}`} className="text-foreground underline-offset-4 hover:underline">
              {actor}
            </Link>
          ) : (
            <span className="text-foreground">{actor}</span>
          )}
          {showFor && person ? (
            <>
              {" for "}
              <Link
                href={`/users/${person.id}`}
                className="text-foreground underline-offset-4 hover:underline"
              >
                {person.name || person.id}
              </Link>
            </>
          ) : null}
          {" · "}
          <time dateTime={log.createdAt} className="tabular-nums text-foreground">
            {formatDate(log.createdAt)}
          </time>
        </p>
        <CopyList items={copyItems(log)} />
        {meta.reason ? <p className="text-sm text-foreground">Reason: {meta.reason}</p> : null}
        {meta.notes.length > 0 && (
          <ul className="space-y-1 text-sm text-muted-foreground">
            {meta.notes
              .filter((note) => note.value !== meta.reason)
              .map((note) => (
                <li key={note.label}>
                  <span className="text-foreground">{note.label}: </span>
                  {note.value}
                </li>
              ))}
          </ul>
        )}
      </header>

      {read.unparsed ? (
        <p className="max-w-[65ch] text-sm">
          This event is stored as text, not fields. Open the stored values to read it.
        </p>
      ) : read.changes.length > 0 ? (
        <ul className="divide-y divide-border border-y border-border">
          {read.changes.map((change) => (
            <li key={change.key} className="grid gap-1 py-3 sm:grid-cols-[minmax(8rem,12rem)_1fr] sm:gap-6">
              <p className="text-sm font-medium">{humanizeKey(change.key)}</p>
              <p className="text-sm text-foreground">
                <span className="text-muted-foreground">{tableValue(change.before)}</span>
                <span className="px-2 text-muted-foreground" aria-hidden>
                  →
                </span>
                <span className="sr-only"> changed to </span>
                {tableValue(change.after)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="max-w-[65ch] text-sm">
          {log.previousValue == null && log.newValue == null
            ? "No previous or new value was recorded."
            : "No field differs between the previous value and the new value."}
        </p>
      )}

      <details className="max-w-3xl rounded-lg border bg-card">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Stored values
        </summary>
        <div className="space-y-4 border-t px-3 py-3">
          {href ? (
            <p className="text-sm">
              <Link
                href={href}
                className="text-primary underline-offset-4 hover:underline"
                target={log.entityType === "hackerApplication" ? "_blank" : undefined}
                rel={log.entityType === "hackerApplication" ? "noopener noreferrer" : undefined}
              >
                Open this record
              </Link>
            </p>
          ) : null}
          <Stored label="Previous value" raw={log.previousValue} />
          <Stored label="New value" raw={log.newValue} />
          <Stored label="Metadata" raw={log.metadata} />
        </div>
      </details>
    </div>
  );
}

function copyItems(log: LogRow) {
  const items: { label: string; value: string }[] = [];
  const person = log.subject;
  if (person?.email) items.push({ label: "Email", value: person.email });
  if (person) items.push({ label: "User id", value: person.id });
  else if (PERSON_ENTITY_TYPES.has(log.entityType) && !log.entityId.includes(",")) {
    items.push({ label: "User id", value: log.entityId });
  } else if (log.entityId) {
    items.push({ label: "Record id", value: log.entityId });
  }
  items.push({ label: "Log id", value: log.id });
  return items;
}

function CopyList({ items }: { items: { label: string; value: string }[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <CopyLine key={item.label} label={item.label} value={item.value} />
      ))}
    </ul>
  );
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus("idle"), 1600);
  };

  return (
    <li className="flex items-start gap-3 text-sm">
      <span className="w-16 shrink-0 pt-0.5 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-all font-mono text-xs leading-5 text-foreground">
        {value}
      </span>
      <button
        type="button"
        onClick={copy}
        aria-label={status === "copied" ? `${label} copied` : `Copy ${label}`}
        className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {status === "copied" ? (
          <Check className="size-3.5" aria-hidden />
        ) : (
          <Copy className="size-3.5" aria-hidden />
        )}
      </button>
      <span className="pt-0.5 text-xs text-muted-foreground" aria-live="polite">
        {status === "copied" ? "Copied" : status === "failed" ? "Select the text instead" : ""}
      </span>
    </li>
  );
}

function Stored({ label, raw }: { label: string; raw: string | null }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-xs text-foreground [scrollbar-color:hsl(var(--border))_transparent]">
        {prettyStored(raw)}
      </pre>
    </div>
  );
}
