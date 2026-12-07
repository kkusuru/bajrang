// Pure court-booking rules (no DB, no server imports) so they can be unit-tested
// and shared by server actions and client components.
//
// Times are minutes since midnight in India time. Midnight at the *end* of the
// day is 1440 ("24:00"), so an 11:00 AM – 12:00 AM day is 660 → 1440.

import { ACADEMY_TIME_ZONE } from "./membership";

export const DEFAULT_BOOKING = { openMinute: 660, closeMinute: 1440, slotMinutes: 60, daysAhead: 7 } as const;
export const SLOT_LENGTHS = [30, 45, 60, 90, 120] as const;
/** A member may hold at most this many court slots on one day (admins are exempt). */
export const MAX_BOOKINGS_PER_DAY = 2;

export type BookingConfig = { openMinute: number; closeMinute: number; slotMinutes: number; daysAhead: number };
export type CourtSlot = { start: number; end: number };

/** "18:30" → 1110. "00:00" as a *closing* time means midnight at the end of the day (1440). */
export function parseHHMM(value: string, { asClosing = false } = {}) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return asClosing && minutes === 0 ? 1440 : minutes;
}

/** 1110 → "18:30"; 1440 → "00:00" (for `<input type="time">`). */
export function toHHMM(minutes: number) {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** 660 → "11:00 AM"; 1440 → "12:00 AM". */
export function formatMinutes(minutes: number) {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

/** Whole slots between opening and closing; a trailing partial slot is dropped. */
export function buildSlots({ openMinute, closeMinute, slotMinutes }: Pick<BookingConfig, "openMinute" | "closeMinute" | "slotMinutes">): CourtSlot[] {
  const slots: CourtSlot[] = [];
  if (slotMinutes <= 0) return slots;
  for (let start = openMinute; start + slotMinutes <= closeMinute; start += slotMinutes) {
    slots.push({ start, end: start + slotMinutes });
  }
  return slots;
}

const DAY_MS = 86_400_000;

/** Bookable calendar days ("YYYY-MM-DD"), today first. */
export function bookingDates(today: string, daysAhead: number) {
  const base = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: Math.max(1, daysAhead) }, (_, i) => new Date(base + i * DAY_MS).toISOString().slice(0, 10));
}

/** Minutes since midnight right now, in India time. */
export function academyNowMinutes(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: ACADEMY_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/** A slot can no longer be booked once it has started. */
export function isSlotPast(date: string, start: number, today: string, nowMinutes: number) {
  return date < today || (date === today && start <= nowMinutes);
}

export function overlaps(a: CourtSlot, b: CourtSlot) {
  return a.start < b.end && b.start < a.end;
}

/** "2026-11-27" → "Fri, 27 Nov" */
export function formatBookingDate(date: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

export function formatSlot(slot: CourtSlot) {
  return `${formatMinutes(slot.start)} – ${formatMinutes(slot.end)}`;
}

/**
 * wa.me link that opens a chat with the academy's booking number, with a
 * ready-to-send message. `detail` (court, day, time) is added when known.
 * Returns null for anything that isn't a stored "+91XXXXXXXXXX" number.
 */
export function whatsappBookingUrl(number: string | null | undefined, academyName: string, detail?: string) {
  const digits = number?.replace(/\D/g, "") ?? "";
  if (!/^91\d{10}$/.test(digits)) return null;
  const text = detail
    ? `Hi ${academyName}! I'd like to book ${detail}. Is it available?`
    : `Hi ${academyName}! I'd like to book a badminton court. Which slots are free?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
