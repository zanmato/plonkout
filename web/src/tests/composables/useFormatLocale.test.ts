import { describe, it, expect } from "vitest";
import { deviceRegion, formatLocale } from "@/composables/useFormatLocale";
import { startTime } from "@/utils/relativeDate";

const evening = new Date(2026, 11, 4, 18, 30);

describe("formatLocale", () => {
  it("takes the region from the first device language that has one", () => {
    expect(deviceRegion(["sv", "sv-SE", "en-US"])).toBe("SE");
    expect(deviceRegion(["en"])).toBeUndefined();
    expect(deviceRegion(["not a tag", "en-GB"])).toBe("GB");
  });

  it("writes English on a Swedish phone the Swedish way", () => {
    expect(formatLocale("en", "auto", "SE")).toBe("en-SE");
    expect(startTime(evening, formatLocale("en", "auto", "SE"))).toBe("18:30");
    expect(startTime(evening, formatLocale("en", "auto", "US"))).toMatch(/^6:30\sPM$/);
  });

  it("keeps the clock the user picked", () => {
    expect(startTime(evening, formatLocale("en", "24", "US"))).toBe("18:30");
    expect(startTime(evening, formatLocale("sv", "12", "SE"))).toMatch(/^6:30\s/);
    expect(startTime(evening, formatLocale("en", "24"))).toBe("18:30");
  });
});
