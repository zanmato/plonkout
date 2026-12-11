import { describe, it, expect } from "vitest";
import { FIRST_SAVE_STATE, nextViewKey, scrollAfterNavigation } from "@/utils/viewKey";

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
    expect(nextViewKey("/workout", workout(), workout("w1"), FIRST_SAVE_STATE)).toBe("/workout");
    // and a later move on from there still starts afresh
    expect(nextViewKey("/workout", workout("w1"), workout("w2"))).toBe("/workout/w2");
  });

  it("starts afresh when an unsaved workout is duplicated", () => {
    // Duplicate pushes the copy's id without the first save state
    expect(nextViewKey("/workout", workout(), workout("copy"), { back: "/log" })).toBe("/workout/copy");
    expect(nextViewKey("/workout", workout(), workout("copy"))).toBe("/workout/copy");
  });

  it("keys other pages by path", () => {
    expect(nextViewKey("/log", { name: "log", path: "/log", params: {} }, { name: "plan", path: "/plan", params: {} })).toBe("/plan");
  });
});

describe("scrollAfterNavigation", () => {
  const tab = (path: string) => ({ name: path.slice(1), path, params: {} });

  it("starts a new view at the top", () => {
    expect(scrollAfterNavigation(tab("/log"), tab("/plan"))).toEqual({ top: 0 });
    expect(scrollAfterNavigation(tab("/log"), workout("w1"))).toEqual({ top: 0 });
    // Back to the Log too, which loads afresh as it always did
    expect(scrollAfterNavigation(workout("w1"), tab("/log"))).toEqual({ top: 0 });
  });

  it("keeps the place when the view stays", () => {
    // Only the query changed, such as the Food day
    expect(scrollAfterNavigation(tab("/food"), tab("/food"))).toBe(false);
    // The editor's first save gives the workout its id
    expect(scrollAfterNavigation(workout(), workout("w1"), FIRST_SAVE_STATE)).toBe(false);
    expect(scrollAfterNavigation(workout(), workout("w1"))).toEqual({ top: 0 });
  });
});
