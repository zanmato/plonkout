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
      [workout("a", "Morning", new Date(2026, 11, 10, 7)), workout("b", "Evening", new Date(2026, 11, 10, 18))],
      today,
    );
    const wrapper = mount(TrainingCard, { props: { graph } });
    expect(wrapper.find('[data-testid="day-detail-title"]').text().replace(/\s+/g, " ")).toBe("Morning + Evening");
    await wrapper.find('[data-testid="day-workout-1"]').trigger("click");
    expect(wrapper.emitted("open")).toEqual([["b"]]);
  });
});
