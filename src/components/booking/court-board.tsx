"use client";

import { AnimatePresence, motion } from "motion/react";
import { CalendarCheck2, Check, Loader2, Lock, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { bookCourt } from "@/app/book/actions";
import { WhatsAppBookButton } from "@/components/booking/book-buttons";
import { Button } from "@/components/ui/button";
import { formatBookingDate, formatMinutes, formatSlot, isSlotPast, overlaps, type CourtSlot } from "@/lib/booking";
import type { CourtBoard as Board } from "@/lib/court-booking-server";
import { cn } from "@/lib/utils";

type Viewer = { signedIn: boolean; blockedReason: string | null };
type SlotState = "free" | "booked" | "mine" | "past";

export function CourtBoard({ board, viewer }: { board: Board; viewer: Viewer }) {
  const [selected, setSelected] = useState<{ courtId: number; slot: CourtSlot } | null>(null);
  const [pending, startTransition] = useTransition();
  const { date, today, nowMinutes } = board;

  function stateOf(courtId: number, slot: CourtSlot): SlotState {
    const hit = board.bookings.find((b) => b.courtId === courtId && overlaps(b, slot));
    if (hit) return hit.mine ? "mine" : "booked";
    return isSlotPast(date, slot.start, today, nowMinutes) ? "past" : "free";
  }

  const selectedCourt = selected && board.courts.find((c) => c.id === selected.courtId);
  const loginHref = `/login?next=${encodeURIComponent(`/book?date=${date}`)}`;

  function confirm() {
    if (!selected) return;
    startTransition(async () => {
      const result = await bookCourt(selected.courtId, date, selected.slot.start);
      if (result?.ok) {
        toast.success(result.message);
        setSelected(null);
      } else if (result) toast.error(result.message);
    });
  }

  return (
    <div className="space-y-6">
      <nav aria-label="Pick a day" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {board.dates.map((d) => {
          const active = d === date;
          return (
            <Link
              key={d}
              href={`/book?date=${d}`}
              scroll={false}
              aria-current={active ? "date" : undefined}
              onClick={() => setSelected(null)}
              className={cn(
                "flex shrink-0 flex-col items-center rounded-2xl border px-4 py-2.5 text-center transition",
                active ? "border-brand bg-brand text-ink" : "border-white/10 bg-white/[0.03] text-white/70 hover:border-white/25 hover:text-white",
              )}
            >
              <span className={cn("text-[11px] font-bold tracking-wider uppercase", active ? "text-ink/70" : "text-white/50")}>
                {d === today ? "Today" : formatBookingDate(d, { weekday: "short" })}
              </span>
              <span className="text-sm font-semibold">{formatBookingDate(d, { day: "numeric", month: "short" })}</span>
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-white/60">
        <p>
          <CalendarCheck2 className="mr-1.5 inline size-4 text-brand-text" aria-hidden />
          {formatBookingDate(date, { weekday: "long", day: "numeric", month: "long" })} · {formatMinutes(board.config.openMinute)} – {formatMinutes(board.config.closeMinute)} IST ·{" "}
          {board.config.slotMinutes}-minute slots
        </p>
        <ul className="flex flex-wrap gap-3 text-xs" aria-label="Legend">
          <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-brand/50 bg-brand/15" /> Available</li>
          <li className="flex items-center gap-1.5"><span className="size-3 rounded bg-white/10" /> Booked</li>
          <li className="flex items-center gap-1.5"><span className="size-3 rounded bg-brand" /> Yours</li>
        </ul>
      </div>

      {viewer.blockedReason && (
        <p className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-200">{viewer.blockedReason}</p>
      )}

      {board.courts.length === 0 ? (
        <p className="rounded-2xl border border-white/10 p-8 text-center text-white/60">No courts are open for booking right now.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {board.courts.map((court) => {
            const states = board.slots.map((s) => stateOf(court.id, s));
            const free = states.filter((s) => s === "free").length;
            return (
              <section key={court.id} data-testid="court-card" aria-labelledby={`court-${court.id}`} className="glass rounded-3xl p-5">
                <header className="mb-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 id={`court-${court.id}`} className="font-display text-lg font-bold text-white">{court.name}</h3>
                    {court.description && <p className="truncate text-xs text-white/50">{court.description}</p>}
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", free ? "bg-brand/15 text-brand-text" : "bg-white/10 text-white/60")}>
                    {free ? `${free} free` : "Full"}
                  </span>
                </header>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {board.slots.map((slot, i) => {
                    const state = states[i]!;
                    const isSelected = selected?.courtId === court.id && selected.slot.start === slot.start;
                    const label = `${court.name}, ${formatSlot(slot)}`;
                    const base = "flex h-12 flex-col items-center justify-center rounded-xl border text-xs font-semibold transition";
                    const time = <span>{formatMinutes(slot.start)}</span>;

                    if (state !== "free") {
                      return (
                        <button
                          key={slot.start}
                          type="button"
                          disabled
                          data-testid="court-slot"
                          data-state={state}
                          aria-label={`${label}: ${state === "mine" ? "your booking" : state === "booked" ? "booked" : "closed"}`}
                          className={cn(
                            base,
                            "cursor-not-allowed",
                            state === "booked" && "border-transparent bg-white/[0.06] text-white/35 line-through grayscale",
                            state === "past" && "border-transparent bg-white/[0.03] text-white/25",
                            state === "mine" && "cursor-default border-brand bg-brand text-ink",
                          )}
                        >
                          {time}
                          <span className={cn("text-[10px] font-medium no-underline", state === "mine" ? "text-ink/70" : "")}>
                            {state === "mine" ? "Yours" : state === "booked" ? "Booked" : "Closed"}
                          </span>
                        </button>
                      );
                    }

                    if (!viewer.signedIn) {
                      return (
                        <Link key={slot.start} href={loginHref} data-testid="court-slot" data-state="free" aria-label={`${label}: available — log in to book`} className={cn(base, "border-brand/40 bg-brand/[0.08] text-white hover:border-brand hover:bg-brand/15")}>
                          {time}
                          <span className="text-[10px] font-medium text-brand-text">Available</span>
                        </Link>
                      );
                    }

                    return (
                      <button
                        key={slot.start}
                        type="button"
                        data-testid="court-slot"
                        data-state="free"
                        aria-label={`${label}: available`}
                        aria-pressed={isSelected}
                        disabled={!!viewer.blockedReason}
                        onClick={() => setSelected(isSelected ? null : { courtId: court.id, slot })}
                        className={cn(
                          base,
                          isSelected
                            ? "border-brand bg-brand/25 text-white ring-2 ring-brand/60"
                            : "border-brand/40 bg-brand/[0.08] text-white hover:border-brand hover:bg-brand/15",
                          "disabled:cursor-not-allowed disabled:opacity-50",
                        )}
                      >
                        {time}
                        <span className="text-[10px] font-medium text-brand-text">{isSelected ? "Selected" : "Available"}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {!viewer.signedIn && board.courts.length > 0 && (
        <p className="flex items-center justify-center gap-2 text-center text-sm text-white/60">
          <Lock className="size-4" aria-hidden />
          <Link href={loginHref} className="font-semibold text-brand-text underline-offset-4 hover:underline">Log in</Link> or{" "}
          <Link href="/register" className="font-semibold text-brand-text underline-offset-4 hover:underline">create an account</Link> to book a court here.
        </p>
      )}

      <AnimatePresence>
        {selected && selectedCourt && (
          <motion.div
            role="region"
            aria-label="Confirm booking"
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="glass fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-3 rounded-2xl border-brand/40 p-4 shadow-2xl shadow-black/50 sm:inset-x-6"
          >
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-white">{selectedCourt.name} · {formatSlot(selected.slot)}</p>
              <p className="text-sm text-white/60">{formatBookingDate(date, { weekday: "long", day: "numeric", month: "long" })}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSelected(null)} aria-label="Clear selection">
              <X className="size-4" />
            </Button>
            <WhatsAppBookButton
              number={board.whatsapp}
              academyName={board.academyName}
              detail={`${selectedCourt.name} on ${formatBookingDate(date, { weekday: "short", day: "numeric", month: "short" })}, ${formatSlot(selected.slot)}`}
              label="WhatsApp"
              className="h-10"
            />
            <Button onClick={confirm} disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              Confirm booking
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
