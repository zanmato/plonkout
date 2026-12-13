<template>
  <div class="space-y-4" data-testid="plan-progress">
    <p
      v-if="exercises.length === 0"
      class="text-sm text-black dark:text-white opacity-70"
    >
      {{ t("plan.progress.empty") }}
    </p>

    <template v-else>
      <!-- One exercise at a time: swipe, or step with the chevrons or dots -->
      <section
        class="bg-white border-3 border-nb-border rounded-xl shadow-brutal-sm p-3 text-black dark:bg-zinc-700 dark:text-white"
        @touchstart.passive="swipeStart"
        @touchend.passive="swipeEnd"
      >
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="w-9 h-9 shrink-0 flex items-center justify-center bg-nb-overlay text-black border-2 border-nb-border rounded-md shadow-brutal-sm active:shadow-none active:translate-x-0.5 active:translate-y-0.5"
            :aria-label="t('plan.progress.previous')"
            data-testid="progress-previous"
            @click="step(-1)"
          >
            <span class="material-icons">chevron_left</span>
          </button>
          <div class="min-w-0 text-center">
            <div class="text-lg font-bold truncate" data-testid="progress-exercise">{{ current!.name }}</div>
            <div class="text-xs font-bold opacity-70">
              {{ t("plan.progress.position", { at: index + 1, count: exercises.length }) }}
            </div>
          </div>
          <button
            type="button"
            class="w-9 h-9 shrink-0 flex items-center justify-center bg-nb-overlay text-black border-2 border-nb-border rounded-md shadow-brutal-sm active:shadow-none active:translate-x-0.5 active:translate-y-0.5"
            :aria-label="t('plan.progress.next')"
            data-testid="progress-next"
            @click="step(1)"
          >
            <span class="material-icons">chevron_right</span>
          </button>
        </div>

        <!-- Planned weight per session, the best set as dots on it -->
        <div ref="frame" class="mt-3">
          <svg
            :viewBox="`0 0 ${W} ${H}`"
            :width="W"
            :height="H"
            class="block"
            role="img"
            :aria-label="t('plan.progress.chart', { exercise: current!.name })"
            data-testid="progress-chart"
          >
            <g class="text-zinc-300 dark:text-zinc-600">
              <line
                v-for="tick in chart.ticks"
                :key="tick.value"
                :x1="LEFT"
                :x2="W - RIGHT"
                :y1="tick.y"
                :y2="tick.y"
                stroke="currentColor"
                stroke-width="1"
              />
            </g>
            <g class="fill-current opacity-70 text-[11px] font-semibold">
              <text
                v-for="tick in chart.ticks"
                :key="tick.value"
                :x="LEFT - 6"
                :y="tick.y + 3.5"
                text-anchor="end"
              >{{ tick.value }}</text>
              <text
                v-for="label in chart.labels"
                :key="label.key"
                :x="label.x"
                :y="H - 4"
                text-anchor="middle"
              >{{ label.text }}</text>
            </g>
            <path :d="chart.done" class="stroke-purple-300" stroke-width="3" fill="none" stroke-linejoin="round" />
            <path
              :d="chart.ahead"
              class="stroke-purple-300"
              stroke-width="3"
              stroke-dasharray="6 5"
              fill="none"
              stroke-linejoin="round"
            />
            <circle
              v-for="dot in chart.dots"
              :key="dot.key"
              :cx="dot.x"
              :cy="dot.y"
              r="6"
              stroke="#000"
              stroke-width="2"
              :class="dot.met ? 'fill-green-400' : 'fill-amber-300'"
              data-testid="progress-dot"
            />
          </svg>
        </div>

        <div class="flex items-center justify-center gap-4 mt-1 text-xs font-semibold">
          <span class="flex items-center gap-1.5"><span class="w-4 h-[3px] bg-purple-300" />{{ t("plan.progress.planned") }}</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full border-2 border-nb-border bg-green-400" />{{ t("plan.progress.met") }}</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full border-2 border-nb-border bg-amber-300" />{{ t("plan.progress.short") }}</span>
        </div>

        <div class="flex justify-center gap-1.5 mt-3">
          <button
            v-for="(exercise, i) in exercises"
            :key="exercise.exerciseId"
            type="button"
            :class="[
              'h-2 rounded border border-nb-border transition-all duration-200',
              i === index ? 'w-5.5 bg-purple-500' : 'w-2 bg-zinc-200 dark:bg-zinc-800',
            ]"
            :aria-label="exercise.name"
            :aria-current="i === index"
            @click="index = i"
          />
        </div>
      </section>

      <!-- Planned against the best set, session by session -->
      <table class="w-full text-sm text-black dark:text-white" data-testid="progress-table">
        <thead>
          <tr class="text-xs font-bold opacity-70 text-left">
            <th class="font-bold pb-1.5 pl-1 w-14">{{ t("plan.progress.session") }}</th>
            <th class="font-bold pb-1.5">{{ t("plan.progress.planned") }}</th>
            <th class="font-bold pb-1.5">{{ t("plan.progress.best") }}</th>
            <th class="w-7"><span class="sr-only">{{ t("plan.progress.result") }}</span></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="point in rows"
            :key="point.sessionId"
            :class="['border-t border-zinc-300 dark:border-zinc-600', point.state === 'next' || point.state === 'skipped' ? 'opacity-70' : '']"
            data-testid="progress-row"
          >
            <td class="py-1.5 pl-1 font-bold">{{ point.label }}</td>
            <td class="py-1.5">{{ point.planned !== null ? `${point.planned} ${weightUnit}` : "" }}</td>
            <td class="py-1.5 font-bold">{{ bestText(point) }}</td>
            <td class="py-1.5">
              <span
                :class="['material-icons text-xl! align-middle', ICON[point.state]!.color]"
                :aria-label="t(`plan.progress.state.${point.state}`)"
              >{{ ICON[point.state]!.icon }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { exerciseProgress, progressExercises, type ProgressPoint, type ProgressState } from "@/utils/planProgress";
import type { PlannedSession } from "@/types/domain";

const props = defineProps<{
  sessions: PlannedSession[];
  weightUnit: string;
}>();

const { t } = useI18n();

// The chart is drawn at the card's own width, so its text keeps its size
const frame = useTemplateRef<HTMLElement>("frame");
const width = ref(320);
const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
function measure() {
  if (frame.value?.clientWidth) width.value = frame.value.clientWidth;
}
watch(frame, (el, old) => {
  if (old) observer?.unobserve(old);
  if (el) {
    observer?.observe(el);
    measure();
  }
});
onMounted(measure);
onUnmounted(() => observer?.disconnect());
const H = 180;
const LEFT = 34;
const RIGHT = 18;
const W = computed(() => width.value);
const TOP = 10;
const BOTTOM = 26;

const ICON: Partial<Record<ProgressState, { icon: string; color: string }>> = {
  met: { icon: "check_circle", color: "text-green-500" },
  short: { icon: "error", color: "text-amber-500" },
  skipped: { icon: "skip_next", color: "opacity-70" },
  next: { icon: "schedule", color: "opacity-70" },
};

const exercises = computed(() => progressExercises(props.sessions));
const index = ref(0);
watch(exercises, (list) => {
  if (index.value >= list.length) index.value = 0;
});
const current = computed(() => exercises.value[index.value]);

/** Only the exercise shown is worked out */
const points = computed(() => (current.value ? exerciseProgress(props.sessions, current.value.exerciseId) : []));

/** Done so far and the next one, the rest is in the chart */
const rows = computed(() => {
  const nextAt = points.value.findIndex((point) => point.state === "next" || point.state === "planned");
  return nextAt === -1 ? points.value : points.value.slice(0, nextAt + 1);
});

function step(by: number) {
  const count = exercises.value.length;
  index.value = (index.value + by + count) % count;
}

let touchX: number | null = null;
function swipeStart(event: TouchEvent) {
  touchX = event.touches[0]?.clientX ?? null;
}
function swipeEnd(event: TouchEvent) {
  const end = event.changedTouches[0]?.clientX;
  if (touchX !== null && end !== undefined && Math.abs(end - touchX) > 50) step(end < touchX ? 1 : -1);
  touchX = null;
}

/** A round step for about four grid lines */
function niceStep(range: number): number {
  const steps = [1, 2.5, 5, 10, 20, 25, 50, 100];
  return steps.find((s) => range / s <= 4) ?? 100;
}

const chart = computed(() => {
  const list = points.value;
  const values = list.flatMap((point) => [point.planned, point.best?.weight ?? null]).filter((v) => v !== null);
  if (values.length === 0) return { ticks: [], labels: [], done: "", ahead: "", dots: [] };
  const stepSize = niceStep(Math.max(...values) - Math.min(...values) || 5);
  const lo = Math.floor(Math.min(...values) / stepSize) * stepSize;
  const hi = Math.max(lo + stepSize, Math.ceil(Math.max(...values) / stepSize) * stepSize);
  const x = (i: number) => LEFT + (list.length > 1 ? (i * (W.value - LEFT - RIGHT)) / (list.length - 1) : (W.value - LEFT - RIGHT) / 2);
  const y = (v: number) => H - BOTTOM - ((v - lo) * (H - TOP - BOTTOM)) / (hi - lo);

  const ticks = [];
  for (let v = lo; v <= hi + 1e-9; v += stepSize) ticks.push({ value: Number(v.toFixed(2)), y: y(v) });

  const line = (from: number, to: number) =>
    list
      .slice(from, to)
      .map((point, i) => (point.planned === null ? null : `${x(from + i).toFixed(1)} ${y(point.planned).toFixed(1)}`))
      .filter(Boolean)
      .map((p, i) => `${i ? "L" : "M"}${p}`)
      .join(" ");
  // Solid up to the last session done with, dashed from there on
  const lastDone = list.findLastIndex((point) => point.state === "met" || point.state === "short" || point.state === "skipped");

  // Every label when they fit, else every other or third
  const every = Math.ceil(list.length / 10);
  return {
    ticks,
    labels: list
      .map((point, i) => ({ key: point.sessionId, x: x(i), text: point.label, show: i % every === 0 }))
      .filter((label) => label.show),
    done: lastDone > 0 ? line(0, lastDone + 1) : "",
    ahead: line(Math.max(lastDone, 0), list.length),
    dots: list.flatMap((point, i) =>
      point.best ? [{ key: point.sessionId, x: x(i), y: y(point.best.weight), met: point.state === "met" }] : [],
    ),
  };
});

function bestText(point: ProgressPoint): string {
  if (point.best) {
    const weight = `${point.best.weight} ${props.weightUnit}`;
    return point.best.reps ? `${weight} × ${point.best.reps}` : weight;
  }
  if (point.state === "next" || point.state === "skipped") return t(`plan.progress.state.${point.state}`);
  return "";
}
</script>
