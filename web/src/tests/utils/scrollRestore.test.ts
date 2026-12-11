import { describe, it, expect } from "vitest";
import { restoreLogTo, takeLogRestore, whenTallEnough } from "@/utils/scrollRestore";

describe("scrollRestore", () => {
  it("hands the Log its place once", () => {
    restoreLogTo(900);
    expect(takeLogRestore()).toBe(900);
    expect(takeLogRestore()).toBeNull();
  });

  it("restores another page's place once it is tall enough, or gives up waiting", async () => {
    Object.defineProperty(window, "innerHeight", { value: 700, configurable: true });
    let height = 1000;
    Object.defineProperty(document.documentElement, "scrollHeight", { get: () => height, configurable: true });
    const place = whenTallEnough(800);
    height = 1600;
    await expect(place).resolves.toEqual({ top: 800 });

    height = 100;
    await expect(whenTallEnough(800, 30)).resolves.toEqual({ top: 800 });
  });
});
