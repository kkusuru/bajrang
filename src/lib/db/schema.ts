import {
  boolean,
  customType,
  date,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { BLOOD_GROUPS, SKILL_LEVELS, USER_STATUSES } from "../constants";

export { BLOOD_GROUPS, SKILL_LEVELS, USER_STATUSES };
export type { BloodGroup, SkillLevel, UserStatus } from "../constants";

// ---------------------------------------------------------------------------
// Better Auth tables (core + admin plugin fields + our additionalFields).
// Keep in sync with `user.additionalFields` in src/lib/auth.ts.
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  // admin plugin
  role: text("role").default("user"),
  banned: boolean("banned").default(false),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
  // academy fields
  phone: text("phone"),
  dateOfBirth: text("date_of_birth"),
  skillLevel: text("skill_level", { enum: SKILL_LEVELS })
    .notNull()
    .default("beginner"),
  status: text("status", { enum: USER_STATUSES }).notNull().default("pending"),
  statusUpdatedAt: timestamp("status_updated_at"),
  bloodGroup: text("blood_group", { enum: BLOOD_GROUPS }),
  // ID card. Both are filled by the `issue_member_code` DB trigger (see the
  // 0004 migration) the first time a member becomes active; member_code never
  // changes afterwards. verify_token is the secret in the card's QR link and is
  // replaced when a card is reissued, which invalidates the old card.
  memberCode: text("member_code").unique(),
  verifyToken: text("verify_token").unique(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at")
      .notNull()
      .$onUpdate(() => new Date()),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at")
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// ---------------------------------------------------------------------------
// Admin-editable website content
// ---------------------------------------------------------------------------

/** Single-row table (id is always 1). */
export const siteSettings = pgTable("site_settings", {
  id: integer("id").primaryKey().default(1),
  academyName: text("academy_name").notNull(),
  tagline: text("tagline").notNull(),
  heroTitle: text("hero_title").notNull(),
  heroSubtitle: text("hero_subtitle").notNull(),
  aboutText: text("about_text").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  whatsapp: text("whatsapp"),
  address: text("address").notNull(),
  mapEmbedUrl: text("map_embed_url"),
  openingHours: text("opening_hours").notNull(),
  instagramUrl: text("instagram_url"),
  facebookUrl: text("facebook_url"),
  youtubeUrl: text("youtube_url"),
  courtsCount: integer("courts_count").notNull().default(0),
  studentsCount: integer("students_count").notNull().default(0),
  yearsRunning: integer("years_running").notNull().default(0),
  titlesWon: integer("titles_won").notNull().default(0),
  // Floating highlight chips on the hero court. A chip with no value is hidden.
  heroChip1Label: text("hero_chip1_label").default("This season"),
  heroChip1Value: text("hero_chip1_value").default("18 state medals"),
  heroChip2Label: text("hero_chip2_label").default("Batch size"),
  heroChip2Value: text("hero_chip2_value").default("Max 1 : 8 ratio"),
  // Court booking. Minutes since midnight (IST); 1440 = midnight at day end.
  bookingOpenMinute: integer("booking_open_minute").notNull().default(660),
  bookingCloseMinute: integer("booking_close_minute").notNull().default(1440),
  bookingSlotMinutes: integer("booking_slot_minutes").notNull().default(60),
  bookingDaysAhead: integer("booking_days_ahead").notNull().default(7),
  playoUrl: text("playo_url"),
  // WhatsApp number for court bookings, stored as "+91XXXXXXXXXX". Null hides the button.
  bookingWhatsapp: text("booking_whatsapp"),
  updatedAt: timestamp("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const coaches = pgTable("coaches", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  title: text("title").notNull(),
  bio: text("bio").notNull(),
  specialties: text("specialties").array().notNull().default([]),
  experienceYears: integer("experience_years").notNull().default(0),
  photoUrl: text("photo_url"),
  achievements: text("achievements"),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const trainingSlots = pgTable("training_slots", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  days: text("days").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  level: text("level", { enum: SKILL_LEVELS }).notNull(),
  capacity: integer("capacity").notNull(),
  enrolled: integer("enrolled").notNull().default(0),
  coachId: integer("coach_id").references(() => coaches.id, {
    onDelete: "set null",
  }),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const programs = pgTable("programs", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  priceMonthly: integer("price_monthly").notNull(),
  features: text("features").array().notNull().default([]),
  isFeatured: boolean("is_featured").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  tag: text("tag"),
  isPublished: boolean("is_published").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const testimonials = pgTable("testimonials", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  quote: text("quote").notNull(),
  rating: integer("rating").notNull().default(5),
  photoUrl: text("photo_url"),
  isPublished: boolean("is_published").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * A member's paid-for program period. `end_date` is computed server-side from
 * start + duration (see src/lib/membership.ts) and never taken from the client.
 * Payment status is derived from fee vs amount_paid.
 */
export const memberships = pgTable(
  "memberships",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    programId: integer("program_id").references(() => programs.id, { onDelete: "set null" }),
    // Snapshot, so history survives renaming or deleting the program.
    programName: text("program_name").notNull(),
    fee: integer("fee").notNull(),
    amountPaid: integer("amount_paid").notNull().default(0),
    startDate: date("start_date").notNull(),
    durationMonths: integer("duration_months").notNull().default(0),
    durationDays: integer("duration_days").notNull().default(0),
    endDate: date("end_date").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("memberships_user_id_idx").on(t.userId), index("memberships_end_date_idx").on(t.endDate)],
);

export const courts = pgTable("courts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * One booked court slot. Times are minutes since midnight (IST) so a change of
 * slot length later still blocks overlapping slots. The unique index is a last
 * line of defence; bookCourt() also checks overlap under an advisory lock.
 */
export const courtBookings = pgTable(
  "court_bookings",
  {
    id: serial("id").primaryKey(),
    courtId: integer("court_id")
      .notNull()
      .references(() => courts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    bookingDate: date("booking_date").notNull(),
    startMinute: integer("start_minute").notNull(),
    endMinute: integer("end_minute").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("court_bookings_slot_uq").on(t.courtId, t.bookingDate, t.startMinute),
    index("court_bookings_date_idx").on(t.bookingDate),
    index("court_bookings_user_idx").on(t.userId),
  ],
);

// drizzle-orm 0.45 has no built-in bytea column; node-postgres returns Buffers.
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/** Uploaded images (member photos, testimonial photos), served by /media/[id]. */
export const media = pgTable("media", {
  id: text("id").primaryKey(),
  contentType: text("content_type").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type User = typeof user.$inferSelect;
export type Testimonial = typeof testimonials.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type SiteSettings = typeof siteSettings.$inferSelect;
export type Coach = typeof coaches.$inferSelect;
export type TrainingSlot = typeof trainingSlots.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type Announcement = typeof announcements.$inferSelect;
export type Court = typeof courts.$inferSelect;
export type CourtBooking = typeof courtBookings.$inferSelect;
