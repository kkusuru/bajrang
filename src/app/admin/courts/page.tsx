import { asc } from "drizzle-orm";
import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cancelBooking } from "@/app/book/actions";
import { ActionButton } from "@/components/admin/action-button";
import { BookingSettingsForm } from "@/components/admin/forms";
import { CourtManager } from "@/components/admin/managers";
import { PageHeader } from "@/components/admin/page-header";
import { bookingDates, formatBookingDate, formatSlot } from "@/lib/booking";
import { getSiteSettings } from "@/lib/content";
import { bookingConfig, getBookingsForDate } from "@/lib/court-booking-server";
import { requireAdmin } from "@/lib/dal";
import { db } from "@/lib/db";
import { courts } from "@/lib/db/schema";
import { academyToday } from "@/lib/membership";
import { cn, formatPhone } from "@/lib/utils";

export const metadata: Metadata = { title: "Courts & bookings" };

export default async function CourtsAdminPage(props: PageProps<"/admin/courts">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const settings = await getSiteSettings();
  const today = academyToday();
  const dates = bookingDates(today, bookingConfig(settings).daysAhead);
  const date = typeof sp.date === "string" && dates.includes(sp.date) ? sp.date : today;

  const [courtRows, dayBookings, todayBookings] = await Promise.all([
    db.select().from(courts).orderBy(asc(courts.sortOrder), asc(courts.id)),
    getBookingsForDate(date),
    date === today ? null : getBookingsForDate(today),
  ]);
  const bookedToday: Record<number, number> = {};
  for (const b of todayBookings ?? dayBookings) bookedToday[b.courtId] = (bookedToday[b.courtId] ?? 0) + 1;

  return (
    <>
      <PageHeader title="Courts & bookings" description="Add or remove courts, set booking hours and the Playo link, and manage bookings.">
        <Link href="/book" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-text hover:underline">
          View booking page <ExternalLink className="size-3.5" aria-hidden />
        </Link>
      </PageHeader>

      <div className="space-y-10">
        <section aria-labelledby="hours-heading" className="glass rounded-3xl p-6 sm:p-8">
          <h2 id="hours-heading" className="font-display mb-5 text-xl font-bold text-white">Booking hours & Playo</h2>
          {settings ? <BookingSettingsForm settings={settings} /> : <p className="text-white/60">Save the site information first.</p>}
        </section>

        <section aria-labelledby="courts-heading">
          <h2 id="courts-heading" className="font-display mb-4 text-xl font-bold text-white">
            Courts <span className="text-base font-medium text-white/50">({courtRows.filter((c) => c.isActive).length} open)</span>
          </h2>
          <CourtManager courts={courtRows} bookedToday={bookedToday} />
        </section>

        <section aria-labelledby="bookings-heading">
          <h2 id="bookings-heading" className="font-display mb-4 text-xl font-bold text-white">Bookings</h2>
          <nav aria-label="Pick a day" className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {dates.map((d) => (
              <Link
                key={d}
                href={`/admin/courts?date=${d}`}
                aria-current={d === date ? "date" : undefined}
                className={cn(
                  "shrink-0 rounded-xl border px-3 py-2 text-sm font-semibold transition",
                  d === date ? "border-brand bg-brand text-ink" : "border-white/10 text-white/70 hover:border-white/25 hover:text-white",
                )}
              >
                {d === today ? "Today" : formatBookingDate(d)}
              </Link>
            ))}
          </nav>
          {dayBookings.length === 0 ? (
            <p className="rounded-2xl border border-white/10 p-8 text-center text-sm text-white/55">No bookings on {formatBookingDate(date)}.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {dayBookings.map((b) => (
                <li key={b.id} data-testid="admin-booking" className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-white">
                      {b.courtName} · {formatSlot(b)}
                    </p>
                    <p className="truncate text-sm text-white/60">
                      {b.name} · {formatPhone(b.phone)} · {b.email}
                    </p>
                  </div>
                  <ActionButton action={cancelBooking.bind(null, b.id)} variant="ghost" confirm="Click to confirm">
                    Cancel booking
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
