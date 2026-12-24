import { z } from "zod";

export const BANNER_AUDIENCE_GROUPS = [
  {
    label: "Access",
    options: [
      { value: "logged_in", label: "Logged in" },
      { value: "logged_out", label: "Logged out" },
    ],
  },
  {
    label: "Application",
    options: [
      { value: "not_applied", label: "Not applied" },
      { value: "draft", label: "Draft" },
      { value: "pending", label: "Pending" },
      { value: "accepted", label: "Accepted" },
      { value: "waitlisted", label: "Waitlisted" },
      { value: "rejected", label: "Rejected" },
    ],
  },
  {
    label: "RSVP",
    options: [
      { value: "rsvpd", label: "RSVP'd" },
      { value: "not_rsvpd", label: "Not RSVP'd" },
      { value: "cancelled", label: "Cancelled" },
    ],
  },
  {
    label: "Role",
    options: [
      { value: "hacker", label: "Hackers" },
      { value: "mentor", label: "Mentors" },
      { value: "volunteer", label: "Volunteers" },
      { value: "judge", label: "Judges" },
      { value: "sponsor", label: "Sponsors" },
      { value: "organizer", label: "Organizers" },
      { value: "admin", label: "Admins" },
    ],
  },
  {
    label: "Other",
    options: [
      { value: "travel_approved", label: "Travel approved" },
      { value: "no_team", label: "No team" },
    ],
  },
] as const;

export const BANNER_AUDIENCES = BANNER_AUDIENCE_GROUPS.flatMap((group) =>
  group.options.map((option) => option.value),
);

const audienceSet = new Set<string>(BANNER_AUDIENCES);

const audienceLabel = Object.fromEntries(
  BANNER_AUDIENCE_GROUPS.flatMap((group) =>
    group.options.map((option) => [option.value, option.label]),
  ),
);

export function formatBannerAudience(audience: string[] | null | undefined) {
  if (!audience || audience.length === 0) return "Everyone";
  return audience.map((value) => audienceLabel[value] ?? value).join(", ");
}

export const bannerSchema = z.object({
  type: z.enum(["info", "warning", "success", "error"]),
  message: z.string().min(1, "Message is required"),
  linkText: z.string().nullable().optional(),
  linkUrl: z
    .string()
    .url("Must be a valid URL")
    .nullable()
    .optional()
    .or(z.literal("")),
  isActive: z.boolean().default(true),
  expiresAt: z.coerce.date().nullable().optional(),
  audience: z
    .array(
      z.string().refine((value) => audienceSet.has(value), "Unknown audience"),
    )
    .optional(),
});

export type BannerInput = z.infer<typeof bannerSchema>;
