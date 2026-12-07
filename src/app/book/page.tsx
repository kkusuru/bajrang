import type { Metadata } from "next";
import { PlayoButton, WhatsAppBookButton } from "@/components/booking/book-buttons";
import { CourtBoard } from "@/components/booking/court-board";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/sections";
import { getSiteSettings } from "@/lib/content";
import { getCourtBoard } from "@/lib/court-booking-server";
import { getSession } from "@/lib/dal";

export const metadata: Metadata = {
  title: "Book a court",
  description: "See which badminton courts are free and book an hourly slot online or on Playo.",
};

export default async function BookPage(props: PageProps<"/book">) {
  const [{ date }, session] = await Promise.all([props.searchParams, getSession()]);
  const [board, settings] = await Promise.all([
    getCourtBoard(typeof date === "string" ? date : undefined, session?.user.id ?? null),
    getSiteSettings(),
  ]);
  const blockedReason =
    session?.user.status === "inactive" ? "Your account is inactive, so online booking is paused. Contact the academy, or book on Playo." : null;

  return (
    <>
      <Navbar academyName={settings?.academyName} user={session ? { name: session.user.name, role: session.user.role } : null} />
      <main id="main" className="relative overflow-clip pt-28 pb-20 sm:pt-32">
        <div aria-hidden className="court-grid absolute inset-x-0 top-0 h-96 opacity-40" />
        <div className="relative mx-auto max-w-7xl px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.3em] text-brand-text uppercase">Court booking</p>
              <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-balance text-white sm:text-5xl">
                Grab a court. <span className="text-gradient">Own the hour.</span>
              </h1>
              <p className="mt-4 text-lg text-white/60">
                {board.courts.length} court{board.courts.length === 1 ? "" : "s"} · pick a day and a free slot. Booked slots are greyed out.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <WhatsAppBookButton number={board.whatsapp} academyName={board.academyName} />
              <PlayoButton url={board.playoUrl} />
            </div>
          </div>
          <CourtBoard board={board} viewer={{ signedIn: !!session, blockedReason }} />
        </div>
      </main>
      {settings && <Footer settings={settings} />}
    </>
  );
}
