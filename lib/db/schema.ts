import type { AdapterAccount } from "@auth/core/adapters";
import { sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const users = pgTable("user", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  email: text("email").notNull(),
  emailVerified: timestamp("emailVerified"),
  password: text("password"),
  image: text("image"),
  role: text("role").default("unassigned").notNull(),
  applicationStatus: text("applicationStatus").notNull().default("not_applied"),
  // True only after the accept/reject email for the current status was sent.
  decisionEmailSent: boolean("decisionEmailSent"),
  acceptedAt: timestamp("acceptedAt"),
  rsvpAt: timestamp("rsvpAt"),
  cancelledAt: timestamp("cancelledAt"),
  rsvpReminderSentAt: timestamp("rsvpReminderSentAt"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type User = typeof users.$inferSelect;

export const passwordResetTokens = pgTable("passwordResetToken", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  token: text("token"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
});

export const accounts = pgTable(
  "account",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccount["type"]>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => ({
    compoundKey: sql`CONCAT(${account.provider}, ${account.providerAccountId})`,
  }),
);

export const profiles = pgTable("profile", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId")
    .unique()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bio: text("bio"),
  hobbies: text("hobbies"),
  skills: text("skills").array(),
  askMeAbout: text("askMeAbout"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const profileIntegrations = pgTable("profileIntegration", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  profileId: text("profileId")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  url: text("url").notNull(),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
export type ProfileIntegration = typeof profileIntegrations.$inferSelect;
export type NewProfileIntegration = typeof profileIntegrations.$inferInsert;

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires").notNull(),
});

export const verificationTokens = pgTable("verificationToken", {
  identifier: text("identifier").notNull(),
  token: text("token").notNull(),
  expires: timestamp("expires").notNull(),
});

export const authenticators = pgTable("authenticator", {
  credentialID: text("credentialID").notNull(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  providerAccountId: text("providerAccountId").notNull(),
  credentialPublicKey: text("credentialPublicKey").notNull(),
  counter: integer("counter").notNull(),
  credentialDeviceType: text("credentialDeviceType").notNull(),
  credentialBackedUp: boolean("credentialBackedUp").notNull(),
  transports: text("transports"),
});

export const emailVerificationTokens = pgTable("emailVerificationToken", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  email: text("email").notNull(),
  code: text("code").notNull(),
  expires: timestamp("expires").notNull(),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const hackerApplications = pgTable("hackerApplication", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId")
    .unique()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  firstName: text("firstName"),
  lastName: text("lastName"),
  age: integer("age"),
  email: text("email"),
  github: text("github"),
  linkedin: text("linkedin"),
  personalWebsite: text("personalWebsite"),
  resumeUrl: text("resume"),
  shareResume: boolean("shareResume"),
  school: text("school"),
  levelOfStudy: text("levelOfStudy"),
  country: text("country"),
  shortAnswer1: text("shortAnswer1"),
  shortAnswer2: text("shortAnswer2"),
  hackathonsAttended: text("hackathonsAttended"),
  mlhCheckbox1: boolean("mlhCheckbox1"),
  mlhCheckbox2: boolean("mlhCheckbox2"),
  mlhCheckbox3: boolean("mlhCheckbox3"),
  submissionStatus: text("submissionStatus").notNull().default("draft"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  internalResult: text("internalResult").default("pending"),
  internalNotes: text("internalNotes"),
  reviewCount: integer("reviewCount").default(0).notNull(),
  averageRating: integer("averageRating"),
  normalizedAvgRating: integer("normalizedAvgRating"),
  lastNormalizedAt: timestamp("lastNormalizedAt"),
  isTeam: boolean("isTeam").notNull().default(false),
  applicationType: text("applicationType"),
  xUrl: text("xUrl"),
  needsTravelReimbursement: boolean("needsTravelReimbursement"),
  travelAmount: integer("travelAmount"),
  travelFrom: text("travelFrom"),
  travelDecision: text("travelDecision"),
  travelApprovedAmount: integer("travelApprovedAmount"),
  travelReviewedBy: text("travelReviewedBy").references(() => users.id, {
    onDelete: "set null",
  }),
  travelReviewedAt: timestamp("travelReviewedAt"),
  travelClaimAmount: integer("travelClaimAmount"),
  travelClaimGas: integer("travelClaimGas"),
  travelClaimOrigin: text("travelClaimOrigin"),
  travelClaimSubmittedAt: timestamp("travelClaimSubmittedAt"),
});

export const teams = pgTable("team", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  isPublic: boolean("isPublic").notNull().default(false),
  inviteToken: text("inviteToken").notNull().unique(),
  lookingFor: text("lookingFor"),
  answersLocked: boolean("answersLocked").notNull().default(false),
  essay: text("essay"),
  essayUpdatedBy: text("essayUpdatedBy").references(() => users.id, {
    onDelete: "set null",
  }),
  essayUpdatedAt: timestamp("essayUpdatedAt"),
  createdBy: text("createdBy")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const teamMembers = pgTable(
  "teamMember",
  {
    teamId: text("teamId")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    marsAnswer: text("marsAnswer"),
    joinedAt: timestamp("joinedAt")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.teamId, table.userId] }),
  }),
);

export type Team = typeof teams.$inferSelect;
export type TeamMember = typeof teamMembers.$inferSelect;

export const applicationReviews = pgTable("applicationReview", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  applicationId: text("applicationId")
    .notNull()
    .references(() => hackerApplications.id, { onDelete: "cascade" }),
  reviewerId: text("reviewerId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  adjusted_rating: integer("adjusted_rating"), // Adjusted rating after normalization, used for the actual rankings and decisions
  reviewDuration: integer("reviewDuration"), // Duration in seconds
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type ApplicationReview = typeof applicationReviews.$inferSelect;
export type NewApplicationReview = typeof applicationReviews.$inferInsert;

export type HackerApplicationsInsertData =
  typeof hackerApplications.$inferInsert;
export type HackerApplicationsSelectData =
  typeof hackerApplications.$inferSelect;

export const rsvp = pgTable("rsvp", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId")
    .unique()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  emergencyContactName: text("emergencyContactName").notNull(),
  relationshipToParticipant: text("relationshipToParticipant").notNull(),
  emergencyContactPhoneNumber: text("emergencyContactPhoneNumber").notNull(),
  alternativePhoneNumber: text("alternativePhoneNumber"),
  dietaryRestrictions: text("dietaryRestrictions"),
  tshirtSize: text("tshirtSize").notNull(),
  agreeToTerms: boolean("agreeToTerms").notNull(),
  travelTermsAgreed: boolean("travelTermsAgreed").notNull().default(false),
  mediaConsent: boolean("mediaConsent").notNull(),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type RsvpInsert = typeof rsvp.$inferInsert;
export type RsvpSelect = typeof rsvp.$inferSelect;

export const auditLogs = pgTable("auditLog", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  action: text("action").notNull(),
  entityType: text("entityType").notNull(),
  entityId: text("entityId").notNull(),
  previousValue: text("previousValue"),
  newValue: text("newValue"),
  metadata: text("metadata"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;

export const checkIns = pgTable("checkIn", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  eventName: text("eventName").notNull(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type CheckIn = typeof checkIns.$inferSelect;
export type NewCheckIn = typeof checkIns.$inferInsert;

// Snapshot of last year's submitted applicants, keyed by normalized email.
export const priorYear = pgTable("priorYear", {
  email: text("email").primaryKey(),
  status: text("status").notNull(),
  rsvped: boolean("rsvped").notNull(),
  checkedIn: boolean("checkedIn").notNull(),
});

export type PriorYear = typeof priorYear.$inferSelect;

export const challenges = pgTable("challenges", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  category: text("category").notNull(),
  points: integer("points").notNull(),
  difficulty: text("difficulty").notNull().default("easy"), // easy, medium, hard
  shortDescription: text("shortDescription").notNull().default(""),
  instructions: text("instructions").notNull(),
  hints: text("hints").array().notNull(),
  qrCode: boolean("qrCode").notNull(),
  submissionInstructions: text("submissionInstructions").notNull(),
  maxCompletions: integer("maxCompletions"),
  enabled: boolean("enabled").notNull().default(true),
  deadlineStart: timestamp("deadlineStart"),
  deadlineEnd: timestamp("deadlineEnd"),
  showTime: timestamp("showTime"),
});

export type Challenge = typeof challenges.$inferSelect;

export const challengesSubmitted = pgTable(
  "challengesSubmitted",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    challengeId: text("challengeId")
      .notNull()
      .references(() => challenges.id, { onDelete: "cascade" }),
    submittedAt: timestamp("submittedAt")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => ({
    uniq: unique().on(t.userId, t.challengeId),
  }),
);

export type ChallengeSubmission = typeof challengesSubmitted.$inferSelect;
export type NewChallengeSubmission = typeof challengesSubmitted.$inferInsert;

export const schedule = pgTable("schedule", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  eventName: text("eventName").notNull(),
  eventDescription: text("eventDescription"),
  type: text("type").notNull(),
  location: text("location"),
  startTime: timestamp("startTime").notNull(),
  endTime: timestamp("endTime").notNull(),
  customTime: text("customTime"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type Schedule = typeof schedule.$inferSelect;
export type NewSchedule = typeof schedule.$inferInsert;

export const pointsTransactions = pgTable("pointsTransaction", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  points: integer("points").notNull(),
  referenceId: text("referenceId"),   // The id of the challenge / shop item / whatever the points were for
  metadata: jsonb("metadata"),
});

export type PointsTransaction = typeof pointsTransactions.$inferSelect;
export type NewPointsTransaction = typeof pointsTransactions.$inferInsert;

export const userBalance = pgTable("userBalance", {
  userId: text("userId")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  points: integer("points").notNull().default(0),
});

export type UserBalance = typeof userBalance.$inferSelect;
export type NewUserBalance = typeof userBalance.$inferInsert;

export const pointsBannedUsers = pgTable("pointsBannedUsers", {
  userId: text("userId")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  bannedAt: timestamp("bannedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  bannedBy: text("bannedBy").references(() => users.id),
  reason: text("reason"),
});

export type PointsBannedUser = typeof pointsBannedUsers.$inferSelect;
export type NewPointsBannedUser = typeof pointsBannedUsers.$inferInsert;

export const banners = pgTable("banner", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  type: text("type").notNull().default("info"), // "info" | "warning" | "success" | "error"
  message: text("message").notNull(),
  linkText: text("linkText"),
  linkUrl: text("linkUrl"),
  isActive: boolean("isActive").notNull().default(true),
  expiresAt: timestamp("expiresAt"),
  // Empty means everyone. Otherwise the visitor must match any listed audience.
  audience: text("audience")
    .array()
    .notNull()
    .default(sql`'{}'`),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type Banner = typeof banners.$inferSelect;
export type NewBanner = typeof banners.$inferInsert;

export const emailCampaigns = pgTable("emailCampaign", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  // Internal label. Recipients see subject, not this.
  name: text("name").default(""),
  templateId: text("templateId").notNull(),
  subject: text("subject").notNull(),
  customHtml: text("customHtml"),
  audienceFilter: text("audienceFilter").notNull(),
  totalRecipients: integer("totalRecipients").notNull().default(0),
  sentCount: integer("sentCount").notNull().default(0),
  failedCount: integer("failedCount").notNull().default(0),
  status: text("status").notNull().default("draft"),
  // "admin" for a person, "cron" for the RSVP reminder schedule.
  source: text("source").notNull().default("admin"),
  createdById: text("createdById").references(() => users.id, {
    onDelete: "cascade",
  }),
  approvedById: text("approvedById").references(() => users.id, {
    onDelete: "set null",
  }),
  approvedAt: timestamp("approvedAt"),
  sentAt: timestamp("sentAt"),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type EmailCampaign = typeof emailCampaigns.$inferSelect;
export type NewEmailCampaign = typeof emailCampaigns.$inferInsert;

export const emailCampaignRecipients = pgTable("emailCampaignRecipient", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  campaignId: text("campaignId")
    .notNull()
    .references(() => emailCampaigns.id, { onDelete: "cascade" }),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("pending"),
  sentAt: timestamp("sentAt"),
  error: text("error"),
});

export type EmailCampaignRecipient = typeof emailCampaignRecipients.$inferSelect;
export type NewEmailCampaignRecipient = typeof emailCampaignRecipients.$inferInsert;

export const emailTemplateRevisions = pgTable("emailTemplateRevision", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  templateId: text("templateId").notNull(),
  subject: text("subject").notNull(),
  html: text("html").notNull(),
  status: text("status").notNull().default("pending"),
  proposedById: text("proposedById")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reviewedById: text("reviewedById").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  reviewedAt: timestamp("reviewedAt"),
});

export type EmailTemplateRevision = typeof emailTemplateRevisions.$inferSelect;

export const shopItems = pgTable("shopItem", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  description: text("description"),
  imageUrl: text("imageUrl"),
  pointsCost: integer("pointsCost").notNull(),
  stock: integer("stock").notNull().default(0),
  maxPerUser: integer("maxPerUser").default(1),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type ShopItem = typeof shopItems.$inferSelect;
export type NewShopItem = typeof shopItems.$inferInsert;

export const shopPurchases = pgTable("shopPurchase", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  itemId: text("itemId")
    .notNull()
    .references(() => shopItems.id, { onDelete: "cascade" }),
  pointsSpent: integer("pointsSpent").notNull(),
  redeemedAt: timestamp("redeemedAt"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type ShopPurchase = typeof shopPurchases.$inferSelect;
export type NewShopPurchase = typeof shopPurchases.$inferInsert;

export const eventConfig = pgTable("eventConfig", {
  id: text("id").primaryKey(),
  phase: text("phase"),
  registrationOpen: timestamp("registrationOpen", {
    withTimezone: true,
  }).notNull(),
  registrationClose: timestamp("registrationClose", {
    withTimezone: true,
  }).notNull(),
  eventStart: timestamp("eventStart", { withTimezone: true }).notNull(),
  eventEnd: timestamp("eventEnd", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type EventConfig = typeof eventConfig.$inferSelect;
export type NewEventConfig = typeof eventConfig.$inferInsert;

export const portalSettings = pgTable("portalSettings", {
  id: text("id").primaryKey(),
  emailsEnabled: boolean("emailsEnabled").notNull().default(false),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type PortalSetting = typeof portalSettings.$inferSelect;

export const acceptanceGrants = pgTable("acceptanceGrant", {
  email: text("email").primaryKey(),
  reason: text("reason").notNull(),
  consumedAt: timestamp("consumedAt"),
  userId: text("userId").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type AcceptanceGrant = typeof acceptanceGrants.$inferSelect;

export const walletPasses = pgTable("walletPass", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  design: text("design").notNull(),
  serialNumber: text("serialNumber"),
  shareUrl: text("shareUrl"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("createdAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updatedAt")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type WalletPass = typeof walletPasses.$inferSelect;
