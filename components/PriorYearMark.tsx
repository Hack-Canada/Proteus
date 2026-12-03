import { BadgeCheck, Ban, CalendarX2, FileText, UserCheck } from "lucide-react";

import type { PriorYearMarkInfo } from "@/lib/prior-year";
import { cn } from "@/lib/utils";

const TONES = {
  "checked-in": { icon: BadgeCheck, className: "text-emerald-600" },
  "rsvp-no-show": { icon: CalendarX2, className: "text-amber-600" },
  accepted: { icon: UserCheck, className: "text-amber-600" },
  cancelled: { icon: Ban, className: "text-muted-foreground" },
  applied: { icon: FileText, className: "text-muted-foreground" },
} as const;

export default function PriorYearMark({
  mark,
}: {
  mark: PriorYearMarkInfo | null | undefined;
}) {
  if (!mark) return null;
  const tone = TONES[mark.tone];
  const Icon = tone.icon;
  return (
    <span title={mark.label} aria-label={mark.label} className="inline-flex shrink-0">
      <Icon className={cn("size-3.5", tone.className)} />
    </span>
  );
}
