import { describe, it, expect } from "vitest";
import { restoreLog, saveLogAnchor, takeLogRestore, whenTallEnough } from "@/utils/scrollRestore";

describe("scrollRestore", () => {
  it("hands the Log the row it left from, once Back returns to it", () => {
    saveLogAnchor({ key: "w1", offset: -20 });
    expect(takeLogRestore()).toBeNull();
    restoreLog(900);
    expect(takeLogRestore()).toEqual({ anchor: { key: "w1", offset: -20 }, top: 900 });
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
