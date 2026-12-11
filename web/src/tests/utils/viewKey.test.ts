import { describe, it, expect } from "vitest";
import { nextViewKey } from "@/utils/viewKey";

const workout = (id = "") => ({ name: "workout-edit", path: id ? `/workout/${id}` : "/workout", params: { id } });
const template = (id = "") => ({ name: "template-edit", path: id ? `/template/${id}` : "/template", params: { id } });

describe("nextViewKey", () => {
  it("starts the editor afresh going from a workout to a template", () => {
    expect(nextViewKey("/workout/w1", workout("w1"), template())).toBe("/template");
    expect(nextViewKey("/workout/w1", workout("w1"), template("t1"))).toBe("/template/t1");
  });

  it("starts the editor afresh going from one workout to another", () => {
    expect(nextViewKey("/workout/w1", workout("w1"), workout("w2"))).toBe("/workout/w2");
    expect(nextViewKey("/workout/w1", workout("w1"), workout())).toBe("/workout");
  });

  it("keeps the editor of a new workout when its first save gives it an id", () => {
    expect(nextViewKey("/workout", workout(), workout("w1"))).toBe("/workout");
    // and a later move on from there still starts afresh
    expect(nextViewKey("/workout", workout("w1"), workout("w2"))).toBe("/workout/w2");
  });

  it("keys other pages by path", () => {
    expect(nextViewKey("/log", { name: "log", path: "/log", params: {} }, { name: "plan", path: "/plan", params: {} })).toBe("/plan");
  });
});
