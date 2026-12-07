import { ArrowRight, CalendarClock, Clock, LayoutGrid, Zap } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { PlayoButton, WhatsAppBookButton } from "@/components/booking/book-buttons";
import { Section } from "@/components/site/section";
import { LinkButton } from "@/components/ui/button";
import { formatMinutes, isSlotPast, MAX_BOOKINGS_PER_DAY, overlaps } from "@/lib/booking";
import type { CourtBoard } from "@/lib/court-booking-server";
import { cn } from "@/lib/utils";

/** Top-down badminton court markings, stretched to fill a card. */
function CourtLines() {
  return (
    <svg aria-hidden viewBox="0 0 200 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-3 h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)] text-white/[0.07]">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke">
        <rect x="1" y="1" width="198" height="98" rx="2" vectorEffect="non-scaling-stroke" />
        <line x1="1" y1="9" x2="199" y2="9" vectorEffect="non-scaling-stroke" />
        <line x1="1" y1="91" x2="199" y2="91" vectorEffect="non-scaling-stroke" />
        <line x1="70" y1="1" x2="70" y2="99" vectorEffect="non-scaling-stroke" />
        <line x1="130" y1="1" x2="130" y2="99" vectorEffect="non-scaling-stroke" />
        <line x1="12" y1="1" x2="12" y2="99" vectorEffect="non-scaling-stroke" />
        <line x1="188" y1="1" x2="188" y2="99" vectorEffect="non-scaling-stroke" />
        <line x1="1" y1="50" x2="70" y2="50" vectorEffect="non-scaling-stroke" />
        <line x1="130" y1="50" x2="199" y2="50" vectorEffect="non-scaling-stroke" />
      </g>
      {/* The net */}
      <line x1="100" y1="0" x2="100" y2="100" stroke="currentColor" strokeWidth="2.5" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" className="text-brand/40" />
    </svg>
  );
}

/** Home-page booking showcase: live availability for today plus every way to book. */
export function CourtsSection({ board }: { board: CourtBoard }) {
  if (board.courts.length === 0) return null;
  const { slots, today, nowMinutes, config } = board;

  const courts = board.courts.map((court) => {
    const states = slots.map((s) => {
      if (board.bookings.some((b) => b.courtId === court.id && overlaps(b, s))) return "booked" as const;
      return isSlotPast(today, s.start, today, nowMinutes) ? ("past" as const) : ("free" as const);
    });
    const free = states.filter((s) => s === "free").length;
    const next = slots.find((_, i) => states[i] === "free");
    return { court, states, free, next };
  });
  const totalFree = courts.reduce((n, c) => n + c.free, 0);
  const nextFree = slots.find((_, i) => courts.some((c) => c.states[i] === "free"));

  const stats = [
    { icon: Zap, value: String(totalFree), label: totalFree === 1 ? "slot free today" : "slots free today" },
    { icon: Clock, value: nextFree ? formatMinutes(nextFree.start) : "Tomorrow", label: "next free slot" },
    { icon: LayoutGrid, value: String(board.courts.length), label: board.courts.length === 1 ? "court" : "courts" },
  ];

  return (
    <Section id="courts">
      <Reveal>
        <div className="relative overflow-clip rounded-[2rem] border border-brand/20 bg-surface p-6 shadow-[0_40px_120px_-60px] shadow-brand/40 sm:p-10 lg:p-12">
          {/* Decorative backdrop: court grid + brand glows. */}
          <div aria-hidden className="court-grid absolute inset-0 opacity-60" />
          <div aria-hidden className="absolute -top-32 -left-24 size-96 rounded-full bg-brand/20 blur-3xl" />
          <div aria-hidden className="absolute -right-24 -bottom-32 size-96 rounded-full bg-cyan-400/15 blur-3xl" />

          <div className="relative grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-bold tracking-[0.2em] text-brand-text uppercase">
                <span className="relative flex size-2" aria-hidden>
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-brand" />
                </span>
                Live court booking
              </p>
              <h2 className="font-display mt-5 text-4xl font-bold tracking-tight text-balance text-white sm:text-5xl">
                Book a court, <span className="text-gradient">play your hour</span>
              </h2>
              <p className="mt-4 text-lg text-white/60">
                Pro-grade courts open {formatMinutes(config.openMinute)} – {formatMinutes(config.closeMinute)} every day in {config.slotMinutes}-minute slots.
                Pick your slot online, or message us on WhatsApp.
              </p>

              <dl className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {stats.map(({ icon: Icon, value, label }) => (
                  <div key={label} className="glass flex min-w-0 items-center gap-3 rounded-2xl px-4 py-3 sm:flex-col sm:items-start sm:gap-0 sm:p-4">
                    <Icon className="size-4 shrink-0 text-brand-text" aria-hidden />
                    <dt className="order-last text-xs text-white/55">{label}</dt>
                    <dd className="font-display text-xl font-bold whitespace-nowrap text-white sm:mt-2 sm:text-2xl lg:text-xl xl:text-2xl">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-8 flex flex-wrap gap-3">
                <LinkButton href="/book" size="lg">
                  Book online <ArrowRight className="size-4" />
                </LinkButton>
                <WhatsAppBookButton number={board.whatsapp} academyName={board.academyName} className="h-12 rounded-2xl px-6 text-base" />
                <PlayoButton url={board.playoUrl} className="h-12 rounded-2xl px-6 text-base" />
              </div>
              <p className="mt-4 flex items-center gap-2 text-xs text-white/55">
                <CalendarClock className="size-3.5 shrink-0" aria-hidden />
                Book up to {config.daysAhead} days ahead · online booking needs a free account · max {MAX_BOOKINGS_PER_DAY} slots a day
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {courts.map(({ court, states, free, next }) => (
                <a
                  key={court.id}
                  href="/book"
                  className="card-hover group relative overflow-clip rounded-3xl border border-white/10 bg-canvas/60 p-5 backdrop-blur"
                  data-testid="court-teaser"
                >
                  <CourtLines />
                  <div className="relative">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-lg font-bold text-white">{court.name}</p>
                        {court.description && <p className="truncate text-xs text-white/55">{court.description}</p>}
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold",
                          free ? "bg-brand text-ink shadow-[0_0_16px_-2px] shadow-brand/70" : "bg-white/10 text-white/60",
                        )}
                      >
                        {free ? `${free} free` : "Full"}
                      </span>
                    </div>
                    {/* One tick per slot through the day: lit = free, dim = booked or gone. */}
                    <div className="mt-5 flex h-8 items-end gap-0.5" aria-hidden>
                      {states.map((s, i) => (
                        <span
                          key={i}
                          className={cn(
                            "flex-1 rounded-sm transition-all duration-300",
                            s === "free" ? "h-full bg-brand/80 group-hover:bg-brand" : s === "booked" ? "h-1/2 bg-white/20" : "h-1/4 bg-white/10",
                          )}
                        />
                      ))}
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-white/55" aria-hidden>
                      <span>{formatMinutes(config.openMinute)}</span>
                      <span>{formatMinutes(config.closeMinute)}</span>
                    </div>
                    <p className="mt-3 text-sm text-white/60">{free ? `${free} slot${free === 1 ? "" : "s"} free today` : "Fully booked today"}</p>
                    {next && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-brand-text">
                        <Clock className="size-3.5" aria-hidden /> Next free {formatMinutes(next.start)}
                        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" aria-hidden />
                      </p>
                    )}
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
