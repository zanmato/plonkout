import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import TrainingCard from "@/components/TrainingCard.vue";
import { buildTrainingGraph } from "@/utils/trainingGraph";
import type { WorkoutSummary } from "@/types/domain";

const today = new Date(2026, 11, 11, 12);
const workout = (id: string, name: string, date: Date): WorkoutSummary =>
  ({ id, name, started: date.toISOString(), ended: null, durationSeconds: null, exercises: [] }) as unknown as WorkoutSummary;

describe("TrainingCard.vue", () => {
  it("lets each workout of a day open on its own", async () => {
    const graph = buildTrainingGraph(
      [workout("a", "Morning", new Date(2026, 11, 11, 7)), workout("b", "Evening", new Date(2026, 11, 11, 10))],
      today,
    );
    const wrapper = mount(TrainingCard, { props: { graph } });
    // Today is shown first, its names plain buttons without an underline
    expect(wrapper.find('[data-testid="day-detail-title"]').text().replace(/\s+/g, " ")).toBe("Morning + Evening");
    expect(wrapper.find('[data-testid="day-workout-0"]').classes()).not.toContain("underline");
    await wrapper.find('[data-testid="day-workout-1"]').trigger("click");
    expect(wrapper.emitted("open")).toEqual([["b"]]);
  });

  it("picks a check that stands out on the day's fill, and a purple ring", async () => {
    const lift = (id: string, date: Date, sets: number) =>
      ({ ...workout(id, "W", date), exercises: [{ name: "Bench", sets, intensity: null }] }) as unknown as WorkoutSummary;
    const graph = buildTrainingGraph(
      [lift("light", new Date(2026, 11, 7, 17), 5), lift("heavy", new Date(2026, 11, 8, 17), 30)],
      today,
    );
    const wrapper = mount(TrainingCard, { props: { graph } });
    const square = (d: number) => wrapper.find(`[data-testid="week-day-${d}"] [data-state]`);
    // A light fill gets a black check, white once the fill is dark
    expect(square(0).classes()).toEqual(expect.arrayContaining(["text-black", "dark:text-white"]));
    // The heaviest fill is dark in light mode and light in dark mode
    expect(square(1).classes()).toEqual(expect.arrayContaining(["text-white", "dark:text-black"]));
    // Today is selected, with a purple ring, a tap moves it
    expect(square(4).classes()).toEqual(expect.arrayContaining(["ring-purple-400", "dark:ring-purple-300"]));
    await wrapper.find('[data-testid="week-day-1"]').trigger("click");
    expect(square(1).classes()).toContain("ring-purple-400");
    expect(square(4).classes()).not.toContain("ring-purple-400");
  });
});
