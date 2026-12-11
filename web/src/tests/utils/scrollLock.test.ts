import { describe, it, expect } from "vitest";
import { lockScroll } from "@/utils/scrollLock";

describe("lockScroll", () => {
  it("pins the page where it was and puts it back when the last hold lets go", () => {
    window.scrollTo(0, 420);
    const first = lockScroll();
    const body = document.body.style;
    // Fixed in place, so touch cannot scroll it on iOS, showing the same spot
    expect(body.position).toBe("fixed");
    expect(body.top).toBe("-420px");
    expect(body.width).toBe("100%");
    expect(document.documentElement.style.overflow).toBe("hidden");

    // A second modal on top keeps it pinned at the same spot
    const second = lockScroll();
    expect(body.top).toBe("-420px");
    first();
    first();
    expect(body.position).toBe("fixed");

    // The last one lets go, the page scrolls again from where it was
    window.scrollTo(0, 0);
    second();
    expect(body.position).toBe("");
    expect(body.top).toBe("");
    expect(document.documentElement.style.overflow).toBe("");
    expect(window.scrollY).toBe(420);
  });
});
