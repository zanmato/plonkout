import { describe, it, expect } from "vitest";
import { startTime, weekdayDate } from "@/utils/dateFormat";

const now = new Date(2026, 11, 14, 12);

describe("weekdayDate", () => {
  it("gives the weekday and the date in the locale's order", () => {
    expect(weekdayDate(new Date(2026, 11, 14, 9, 40), "en-SE", now)).toBe("Mon, 14 Dec");
    expect(weekdayDate(new Date(2026, 11, 14, 9, 40), "en-US", now)).toBe("Mon, Dec 14");
    expect(weekdayDate(new Date(2026, 11, 14, 9, 40), "sv-SE", now)).toBe("mån 14 dec.");
  });

  it("adds the year only for other years", () => {
    expect(weekdayDate(new Date(2025, 11, 4, 18), "en-SE", now)).toBe("Thu, 4 Dec 2025");
  });
});

describe("startTime", () => {
  it("uses the locale's clock", () => {
    expect(startTime(new Date(2026, 11, 14, 18, 30), "sv")).toBe("18:30");
    expect(startTime(new Date(2026, 11, 14, 18, 30), "en")).toMatch(/6:30\s?PM/);
  });
});
