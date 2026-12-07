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

export const PERSON_ENTITY_TYPES = new Set([
  "user",
  "session",
  "travelReimbursement",
]);

export function humanizeKey(key: string): string {
  const spaced = key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function tableValue(value: string | null): string {
  if (value == null || value === "null") return "Not set";
  return value;
}

function shortValue(value: string | null): string {
  if (value == null || value === "null") return "not set";
  if (value.includes("\n") || value.length > 80) return "a longer value";
  return value;
}

export function changePhrase(change: FieldChange): string {
  const label = humanizeKey(change.key);
  const after = shortValue(change.after);
  const before = shortValue(change.before);
  if (change.kind === "removed") return `${label} removed (was ${before})`;
  if (change.before == null || change.before === "null") return `${label} set to ${after}`;
  return `${label} changed from ${before} to ${after}`;
}

export function whatSentence(changes: FieldChange[]): string | null {
  if (changes.length === 0) return null;
  const first = changePhrase(changes[0]);
  if (changes.length === 1) return first;
  const rest = changes.length - 1;
  return `${first}, and ${rest} more ${rest === 1 ? "field" : "fields"}`;
}

export type MetaNote = { label: string; value: string };

export type MetaRead = {
  description: string | null;
  reason: string | null;
  notes: MetaNote[];
};

const NOTE_FIELDS: [string, string][] = [
  ["email", "Email"],
  ["error", "Error"],
  ["attempted_role", "Attempted role"],
  ["updatedBy", "Recorded by"],
];

function storedText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

export function readMeta(raw: string | null): MetaRead {
  const empty = { description: null, reason: null, notes: [] };
  if (!raw) return empty;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (!isRecord(value)) return empty;
  const notes: MetaNote[] = [];
  for (const [key, label] of NOTE_FIELDS) {
    const text = storedText(value[key]);
    if (text) notes.push({ label, value: text });
  }
  return {
    description: storedText(value.description),
    reason: storedText(value.reason),
    notes,
  };
}

export function eventHeadline(
  changes: FieldChange[],
  unparsed: boolean,
  meta: MetaRead,
  recordLabel: string,
): string {
  if (meta.description) return meta.description;
  const fromFields = whatSentence(changes);
  if (fromFields) return fromFields;
  if (unparsed) return `${recordLabel} was stored as text, not as fields.`;
  if (meta.reason) return meta.reason;
  return `No field change was recorded on this ${recordLabel.toLowerCase()}.`;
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
  const travel = changePhrase({
    key: "travelDecision",
    before: "null",
    after: "rejected",
    kind: "changed",
  });
  if (travel !== "Travel decision set to rejected") {
    throw new Error("diff self-check failed");
  }
}

selfCheck();
