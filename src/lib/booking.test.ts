import { describe, expect, it } from "vitest";
import {
  academyNowMinutes,
  bookingDates,
  buildSlots,
  formatMinutes,
  isSlotPast,
  overlaps,
  parseHHMM,
  toHHMM,
  whatsappBookingUrl,
} from "@/lib/booking";

describe("time helpers", () => {
  it("parses HH:MM, with 00:00 as midnight when closing", () => {
    expect(parseHHMM("11:00")).toBe(660);
    expect(parseHHMM("00:00")).toBe(0);
    expect(parseHHMM("00:00", { asClosing: true })).toBe(1440);
    expect(parseHHMM("24:00")).toBeNull();
    expect(parseHHMM("7:00")).toBeNull();
  });

  it("formats minutes for inputs and people", () => {
    expect(toHHMM(1440)).toBe("00:00");
    expect(toHHMM(1110)).toBe("18:30");
    expect(formatMinutes(660)).toBe("11:00 AM");
    expect(formatMinutes(720)).toBe("12:00 PM");
    expect(formatMinutes(1440)).toBe("12:00 AM");
  });
});

describe("buildSlots", () => {
  it("covers 11 AM to midnight in 1-hour slots", () => {
    const slots = buildSlots({ openMinute: 660, closeMinute: 1440, slotMinutes: 60 });
    expect(slots).toHaveLength(13);
    expect(slots[0]).toEqual({ start: 660, end: 720 });
    expect(slots.at(-1)).toEqual({ start: 1380, end: 1440 });
  });

  it("drops a trailing partial slot", () => {
    expect(buildSlots({ openMinute: 600, closeMinute: 750, slotMinutes: 60 })).toEqual([
      { start: 600, end: 660 },
      { start: 660, end: 720 },
    ]);
  });
});

describe("bookingDates", () => {
  it("lists today plus the following days, across a month end", () => {
    expect(bookingDates("2026-11-29", 4)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
  });
});

describe("isSlotPast / overlaps", () => {
  it("blocks slots that have started today and any earlier day", () => {
    expect(isSlotPast("2026-11-27", 660, "2026-11-27", 700)).toBe(true);
    expect(isSlotPast("2026-11-27", 720, "2026-11-27", 700)).toBe(false);
    expect(isSlotPast("2026-11-26", 1380, "2026-11-27", 0)).toBe(true);
    expect(isSlotPast("2026-11-28", 660, "2026-11-27", 1439)).toBe(false);
  });

  it("detects overlapping slots but not touching ones", () => {
    expect(overlaps({ start: 660, end: 720 }, { start: 690, end: 750 })).toBe(true);
    expect(overlaps({ start: 660, end: 720 }, { start: 720, end: 780 })).toBe(false);
  });

  it("reads the clock in India time", () => {
    // 2026-11-27 18:30 UTC = 2026-11-28 00:00 IST
    expect(academyNowMinutes(new Date("2026-11-27T18:30:00Z"))).toBe(0);
    expect(academyNowMinutes(new Date("2026-11-27T05:30:00Z"))).toBe(660);
  });
});

describe("whatsappBookingUrl", () => {
  it("builds a wa.me link with a prefilled message", () => {
    const url = whatsappBookingUrl("+919876543210", "Bajrang", "Court 1 on Mon 7 Dec, 6:00 PM")!;
    expect(url.startsWith("https://wa.me/919876543210?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1]!)).toBe("Hi Bajrang! I'd like to book Court 1 on Mon 7 Dec, 6:00 PM. Is it available?");
  });
  it("uses a general message without details", () => {
    expect(decodeURIComponent(whatsappBookingUrl("+919876543210", "Bajrang")!.split("text=")[1]!)).toContain("book a badminton court");
  });
  it("hides the button for missing or malformed numbers", () => {
    expect(whatsappBookingUrl(null, "x")).toBeNull();
    expect(whatsappBookingUrl("", "x")).toBeNull();
    expect(whatsappBookingUrl("+9112345", "x")).toBeNull();
  });
});
