import { describe, it, expect, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import type { Component } from "vue";
import Plan from "@/views/Plan.vue";
import Food from "@/views/Food.vue";
import FoodGoal from "@/views/FoodGoal.vue";
import Statistics from "@/views/Statistics.vue";
import Workouts from "@/views/Workouts.vue";
import ExerciseStats from "@/components/ExerciseStats.vue";
import RecordsList from "@/components/RecordsList.vue";

// Each loads from the fake backend on mount, so right after mounting it is
// still waiting and shows the dumbbell, sized for a page or for a card
const cases: [string, Component, Record<string, unknown>, string, string][] = [
  ["Plan", Plan, {}, "Loading...", "120"],
  ["Food", Food, {}, "Loading...", "120"],
  ["FoodGoal", FoodGoal, {}, "Loading...", "120"],
  ["Statistics", Statistics, {}, "Loading statistics...", "120"],
  ["Workouts", Workouts, {}, "Loading...", "120"],
  ["RecordsList", RecordsList, {}, "Loading statistics...", "64"],
  ["ExerciseStats", ExerciseStats, { exercise: { name: "Bench Press", type: "strength" }, isOpen: true }, "Loading statistics...", "64"],
];

describe("loading states", () => {
  let wrapper: VueWrapper | undefined;
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
  });

  it.each(cases)("%s shows the dumbbell while it loads", async (_name, view, props, label, size) => {
    wrapper = mount(view, { props, attachTo: document.body, global: { plugins: [PrimeVue] } });
    await wrapper.vm.$nextTick();
    const loader = document.querySelector('[data-testid="dumbbell-loader"]');
    expect(loader?.getAttribute("role")).toBe("status");
    expect(loader?.getAttribute("aria-label")).toBe(label);
    expect(loader?.querySelector("svg")?.getAttribute("width")).toBe(size);
    expect(loader?.querySelectorAll("circle")).toHaveLength(43);

    await flushPromises();
    expect(document.querySelector('[data-testid="dumbbell-loader"]')).toBeNull();
  });
});
