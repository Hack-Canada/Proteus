export type FieldChange = {
  key: string;
  before: string | null;
  after: string | null;
  kind: "added" | "removed" | "changed";
};

export type ValueRead = {
  changes: FieldChange[];
  unparsed: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function leaf(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value === null) return "null";
  return JSON.stringify(value, null, 2);
}

function parseStored(raw: string | null): { value: unknown } | { unparsed: true } | null {
  if (raw == null || raw === "") return null;
  try {
    return { value: JSON.parse(raw) };
  } catch {
    return { unparsed: true };
  }
}

function fromRecord(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): FieldChange[] {
  const keys = [
    ...Object.keys(before ?? {}),
    ...Object.keys(after ?? {}).filter((key) => !(before && key in before)),
  ];
  const changes: FieldChange[] = [];
  for (const key of keys) {
    const had = before != null && key in before;
    const has = after != null && key in after;
    const beforeText = had ? leaf(before?.[key]) : null;
    const afterText = has ? leaf(after?.[key]) : null;
    if (had && has && beforeText === afterText) continue;
    changes.push({
      key,
      before: beforeText,
      after: afterText,
      kind: had && has ? "changed" : has ? "added" : "removed",
    });
  }
  return changes;
}

/** Read two stored JSON values as the fields that differ. Unparsed text has no field list. */
export function readValueDiff(
  previousValue: string | null,
  newValue: string | null,
): ValueRead {
  const previous = parseStored(previousValue);
  const next = parseStored(newValue);
  if (previous && "unparsed" in previous) return { changes: [], unparsed: true };
  if (next && "unparsed" in next) return { changes: [], unparsed: true };

  const before = previous && "value" in previous ? previous.value : null;
  const after = next && "value" in next ? next.value : null;

  if (isRecord(before) || isRecord(after)) {
    return {
      changes: fromRecord(isRecord(before) ? before : null, isRecord(after) ? after : null),
      unparsed: false,
    };
  }

  if (before == null && after == null) return { changes: [], unparsed: false };
  const beforeText = before == null ? null : leaf(before);
  const afterText = after == null ? null : leaf(after);
  if (beforeText === afterText) return { changes: [], unparsed: false };
  return {
    changes: [
      {
        key: "Value",
        before: beforeText,
        after: afterText,
        kind: beforeText != null && afterText != null ? "changed" : afterText != null ? "added" : "removed",
      },
    ],
    unparsed: false,
  };
}

export function prettyStored(raw: string | null): string {
  if (raw == null || raw === "") return "Not recorded";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function selfCheck() {
  const read = readValueDiff(
    JSON.stringify({ status: "pending", note: "a" }),
    JSON.stringify({ status: "accepted" }),
  );
  const status = read.changes.find((change) => change.key === "status");
  const note = read.changes.find((change) => change.key === "note");
  if (
    read.unparsed ||
    read.changes.length !== 2 ||
    status?.kind !== "changed" ||
    status.before !== "pending" ||
    status.after !== "accepted" ||
    note?.kind !== "removed" ||
    note.before !== "a"
  ) {
    throw new Error("diff self-check failed");
  }
  if (!readValueDiff("{", "{}").unparsed) throw new Error("diff self-check failed");
}

selfCheck();
