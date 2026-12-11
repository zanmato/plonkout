import { describe, it, expect, vi, afterEach } from "vitest";
import { followVisualViewport } from "@/utils/viewport";

describe("followVisualViewport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the visible height and never transforms body", () => {
    const transforms: string[] = [];
    const style = document.body.style;
    Object.defineProperty(style, "transform", {
      configurable: true,
      get: () => "",
      set: (value: string) => transforms.push(value),
    });
    vi.stubGlobal("visualViewport", { height: 512 });

    followVisualViewport();

    expect(document.documentElement.style.getPropertyValue("--actual-viewport-height")).toBe("512px");
    // A transformed body would hold the fixed dock and sheets, which jump
    expect(transforms).toEqual([]);
    expect(document.body.getAttribute("style") ?? "").not.toContain("transform");
    delete (style as unknown as Record<string, unknown>).transform;
  });
});
