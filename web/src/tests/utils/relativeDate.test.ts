import { describe, it, expect } from "vitest";
import { relativeDay, startTime } from "@/utils/relativeDate";

const now = new Date(2026, 11, 13, 9, 0);
const daysAgo = (days: number, hour = 18) => new Date(2026, 11, 13 - days, hour, 30);

describe("relativeDay", () => {
  it("names the last week relative to today", () => {
    expect(relativeDay(daysAgo(0, 7), now, "en")).toBe("Today");
    expect(relativeDay(daysAgo(1), now, "en")).toBe("Yesterday");
    expect(relativeDay(daysAgo(2), now, "en")).toBe("2 days ago");
    expect(relativeDay(daysAgo(6), now, "en")).toBe("6 days ago");
  });

  it("says it in Swedish, with a capital", () => {
    expect(relativeDay(daysAgo(0), now, "sv")).toBe("I dag");
    expect(relativeDay(daysAgo(1), now, "sv")).toBe("I går");
    expect(relativeDay(daysAgo(2), now, "sv")).toBe("I förrgår");
  });

  it("gives the date from a week back, with the year only for other years", () => {
    expect(relativeDay(daysAgo(7), now, "en")).toBe("Sun, Dec 6");
    expect(relativeDay(new Date(2025, 11, 4, 18), now, "en")).toBe("Thu, Dec 4, 2025");
  });

  it("counts calendar days, not 24 hours", () => {
    // Late last night is yesterday, even when less than a day ago
    expect(relativeDay(new Date(2026, 11, 12, 23, 50), now, "en")).toBe("Yesterday");
  });
});

describe("startTime", () => {
  it("uses the locale's clock", () => {
    expect(startTime(daysAgo(0), "sv")).toBe("18:30");
    expect(startTime(daysAgo(0), "en")).toMatch(/6:30\s?PM/);
  });
});
