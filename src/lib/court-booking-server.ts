import "server-only";
import { and, asc, count, eq, gte } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { courtBookings, courts, user, type SiteSettings } from "@/lib/db/schema";
import { academyNowMinutes, bookingDates, buildSlots, DEFAULT_BOOKING, type BookingConfig } from "@/lib/booking";
import { getSiteSettings } from "@/lib/content";
import { academyToday } from "@/lib/membership";

export function bookingConfig(settings: SiteSettings | null): BookingConfig {
  if (!settings) return { ...DEFAULT_BOOKING };
  return {
    openMinute: settings.bookingOpenMinute,
    closeMinute: settings.bookingCloseMinute,
    slotMinutes: settings.bookingSlotMinutes,
    daysAhead: settings.bookingDaysAhead,
  };
}

/**
 * Everything the public booking grid needs for one day. Other people's
 * bookings leave the server only as "taken" — never who booked them.
 */
export async function getCourtBoard(requestedDate: string | undefined, viewerId: string | null) {
  await connection();
  const settings = await getSiteSettings();
  const config = bookingConfig(settings);
  const today = academyToday();
  const dates = bookingDates(today, config.daysAhead);
  const date = requestedDate && dates.includes(requestedDate) ? requestedDate : today;

  const [courtRows, bookingRows] = await Promise.all([
    db
      .select({ id: courts.id, name: courts.name, description: courts.description })
      .from(courts)
      .where(eq(courts.isActive, true))
      .orderBy(asc(courts.sortOrder), asc(courts.id)),
    db
      .select({ id: courtBookings.id, courtId: courtBookings.courtId, userId: courtBookings.userId, start: courtBookings.startMinute, end: courtBookings.endMinute })
      .from(courtBookings)
      .where(eq(courtBookings.bookingDate, date)),
  ]);

  return {
    config,
    date,
    dates,
    today,
    nowMinutes: academyNowMinutes(),
    slots: buildSlots(config),
    courts: courtRows,
    bookings: bookingRows.map(({ userId, id, ...b }) => ({ ...b, mine: userId === viewerId, id: userId === viewerId ? id : null })),
    playoUrl: settings?.playoUrl ?? null,
    whatsapp: settings?.bookingWhatsapp ?? null,
    academyName: settings?.academyName ?? "the academy",
  };
}

export type CourtBoard = Awaited<ReturnType<typeof getCourtBoard>>;

/** A member's bookings from today on, soonest first. */
export async function getUpcomingBookings(userId: string) {
  return db
    .select({ id: courtBookings.id, date: courtBookings.bookingDate, start: courtBookings.startMinute, end: courtBookings.endMinute, courtName: courts.name })
    .from(courtBookings)
    .innerJoin(courts, eq(courtBookings.courtId, courts.id))
    .where(and(eq(courtBookings.userId, userId), gte(courtBookings.bookingDate, academyToday())))
    .orderBy(asc(courtBookings.bookingDate), asc(courtBookings.startMinute));
}

/** Admin view: who booked what on a day. */
export async function getBookingsForDate(date: string) {
  return db
    .select({
      id: courtBookings.id,
      courtId: courtBookings.courtId,
      courtName: courts.name,
      start: courtBookings.startMinute,
      end: courtBookings.endMinute,
      name: user.name,
      email: user.email,
      phone: user.phone,
    })
    .from(courtBookings)
    .innerJoin(courts, eq(courtBookings.courtId, courts.id))
    .innerJoin(user, eq(courtBookings.userId, user.id))
    .where(eq(courtBookings.bookingDate, date))
    .orderBy(asc(courtBookings.startMinute), asc(courts.sortOrder), asc(courts.id));
}

export async function countActiveCourts() {
  const [row] = await db.select({ n: count() }).from(courts).where(eq(courts.isActive, true));
  return row?.n ?? 0;
}
