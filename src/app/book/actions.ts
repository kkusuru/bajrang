"use server";

import { and, eq, gte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { bookingDates, buildSlots, formatBookingDate, formatSlot, isSlotPast, MAX_BOOKINGS_PER_DAY, academyNowMinutes } from "@/lib/booking";
import { getSiteSettings } from "@/lib/content";
import { bookingConfig } from "@/lib/court-booking-server";
import { getSession, isAdmin } from "@/lib/dal";
import { db } from "@/lib/db";
import { courtBookings, courts } from "@/lib/db/schema";
import { academyToday } from "@/lib/membership";
import { bookCourtSchema, idSchema } from "@/lib/validations";

// Server Actions are public endpoints: every rule (signed in, inside the
// booking window, on the slot grid, not past, not taken) is enforced here.

function refresh() {
  revalidatePath("/", "layout");
}

export async function bookCourt(rawCourtId: number, rawDate: string, rawStart: number): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Please log in to book a court." };
  if (session.user.status === "inactive") {
    return { ok: false, message: "Your account is inactive — contact the academy to book a court." };
  }
  const parsed = bookCourtSchema.safeParse({ courtId: rawCourtId, date: rawDate, start: rawStart });
  if (!parsed.success) return { ok: false, message: "That slot isn't valid." };
  const { courtId, date, start } = parsed.data;

  const config = bookingConfig(await getSiteSettings());
  const today = academyToday();
  if (!bookingDates(today, config.daysAhead).includes(date)) {
    return { ok: false, message: `Bookings open ${config.daysAhead} day${config.daysAhead === 1 ? "" : "s"} ahead.` };
  }
  const slot = buildSlots(config).find((s) => s.start === start);
  if (!slot) return { ok: false, message: "That time isn't a bookable slot." };
  if (isSlotPast(date, slot.start, today, academyNowMinutes())) {
    return { ok: false, message: "That slot has already started." };
  }

  const [court] = await db.select({ name: courts.name, isActive: courts.isActive }).from(courts).where(eq(courts.id, courtId));
  if (!court?.isActive) return { ok: false, message: "That court isn't available for booking." };

  const userId = session.user.id;
  const admin = isAdmin(session);
  const result = await db.transaction(async (tx) => {
    // Serialise bookings per court+day so the overlap check below can't race.
    await tx.execute(sql`select pg_advisory_xact_lock(${courtId}::int, hashtext(${date}))`);
    const [clash] = await tx
      .select({ id: courtBookings.id })
      .from(courtBookings)
      .where(
        and(
          eq(courtBookings.courtId, courtId),
          eq(courtBookings.bookingDate, date),
          sql`${courtBookings.startMinute} < ${slot.end} and ${courtBookings.endMinute} > ${slot.start}`,
        ),
      );
    if (clash) return "taken" as const;
    if (!admin) {
      const [{ n }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(courtBookings)
        .where(and(eq(courtBookings.userId, userId), eq(courtBookings.bookingDate, date)));
      if (n >= MAX_BOOKINGS_PER_DAY) return "limit" as const;
    }
    await tx.insert(courtBookings).values({ courtId, userId, bookingDate: date, startMinute: slot.start, endMinute: slot.end });
    return "ok" as const;
  });

  if (result === "taken") {
    refresh();
    return { ok: false, message: "Someone just booked that slot — pick another." };
  }
  if (result === "limit") {
    return { ok: false, message: `You can book up to ${MAX_BOOKINGS_PER_DAY} slots a day.` };
  }
  refresh();
  return { ok: true, message: `${court.name} booked · ${formatBookingDate(date)} · ${formatSlot(slot)}` };
}

/** Members cancel their own upcoming bookings; admins can cancel any booking. */
export async function cancelBooking(rawId: number): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Please log in." };
  const id = idSchema.parse(rawId);
  const admin = isAdmin(session);
  const deleted = await db
    .delete(courtBookings)
    .where(
      and(
        eq(courtBookings.id, id),
        ...(admin ? [] : [eq(courtBookings.userId, session.user.id), gte(courtBookings.bookingDate, academyToday())]),
      ),
    )
    .returning({ id: courtBookings.id });
  if (deleted.length === 0) return { ok: false, message: "Booking not found." };
  refresh();
  return { ok: true, message: "Booking cancelled." };
}
