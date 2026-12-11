<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overscroll-none"
    @click="closeModal"
  >
    <NeoPanel
      class="w-full max-w-lg max-h-[90vh] overflow-y-auto overscroll-contain"
      @click.stop
    >
      <!-- Header -->
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-xl font-bold text-black dark:text-white">
          {{ t("exercise.stats.title", { exercise: exercise.name }) }}
        </h3>
        <button
          class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          @click="closeModal"
        >
          <span class="material-icons text-xl">close</span>
        </button>
      </div>

      <!-- Loading State -->
      <div v-if="loading" class="flex items-center justify-center py-8">
        <DumbbellLoader :size="64" :label="t('statistics.loading')" />
      </div>

      <!-- No Data State -->
      <div v-else-if="entries.length === 0" class="text-center py-8">
        <div class="text-base font-bold text-black dark:text-white mb-2">
          {{ t("exercise.stats.noData") }}
        </div>
        <div class="text-sm text-black dark:text-white opacity-70">
          {{ t("exercise.stats.noDataDescription") }}
        </div>
      </div>

      <!-- Stats Content -->
      <div v-else class="space-y-6">
        <!-- Quick Stats -->
        <div class="grid grid-cols-2 gap-4">
          <div
            class="bg-nb-overlay dark:bg-zinc-800 border-2 border-nb-border rounded-lg p-3 text-center"
          >
            <div class="text-lg font-bold text-black dark:text-white">
              {{ totalSets }}
            </div>
            <div class="text-xs text-black dark:text-white opacity-70">
              {{ t("exercise.stats.totalSets") }}
            </div>
          </div>
          <div
            class="bg-nb-overlay dark:bg-zinc-800 border-2 border-nb-border rounded-lg p-3 text-center"
          >
            <div class="text-lg font-bold text-black dark:text-white">
              {{ personalBest }}
            </div>
            <div class="text-xs text-black dark:text-white opacity-70">
              {{ t("exercise.stats.personalBest") }}
            </div>
          </div>
        </div>

        <!-- Progress Chart -->
        <div>
          <h4 class="text-lg font-semibold text-black dark:text-white">
            {{ t("exercise.stats.progressChart") }}
          </h4>
          <div class="text-xs text-black dark:text-white opacity-70 mb-3">
            {{
              exercise.type === "cardio"
                ? t("exercise.stats.longestHint")
                : t("exercise.stats.topSetHint")
            }}
          </div>
          <div v-if="ranges.length > 1" class="flex gap-2 mb-3">
            <button
              v-for="r in ranges"
              :key="r"
              type="button"
              class="flex-1 py-1 text-xs font-bold border-2 border-nb-border rounded-md"
              :class="
                r === activeRange
                  ? 'bg-purple-500 text-white'
                  : 'bg-nb-overlay text-black dark:bg-zinc-800 dark:text-white'
              "
              @click="setRange(r)"
            >
              {{ t(`exercise.stats.range.${r}`) }}
            </button>
          </div>
          <div class="h-64">
            <canvas ref="chartCanvas"></canvas>
          </div>
          <div
            v-if="ranges.length > 1"
            class="text-xs text-center text-black dark:text-white opacity-60 mt-2"
          >
            {{ t("exercise.stats.panHint") }}
          </div>
        </div>

        <!-- Recent Performance -->
        <div v-if="recentSets.length > 0">
          <h4 class="text-lg font-semibold text-black dark:text-white mb-3">
            {{ t("exercise.stats.recentPerformance") }}
          </h4>
          <div class="space-y-2">
            <div
              v-for="set in recentSets.slice(0, 5)"
              :key="`${set.date}-${set.index}`"
              class="flex justify-between items-center py-2 px-3 bg-nb-overlay dark:bg-zinc-800 border border-nb-border rounded"
            >
              <div class="text-sm text-black dark:text-white">
                {{ formatDate(set.date) }}
                <span
                  v-if="set.intensity"
                  class="ml-1 text-xs font-bold uppercase opacity-70"
                >
                  {{ t(`exercise.intensity.${set.intensity}`) }}
                </span>
              </div>
              <div class="text-sm font-semibold text-black dark:text-white">
                <span v-if="exercise.type === 'cardio'">
                  {{ set.time || "0:00" }}
                  <span v-if="set.distance" class="ml-1 opacity-70">
                    ({{ set.distance }}{{ distanceUnit }})
                  </span>
                </span>
                <span v-else>
                  {{ set.weight || 0 }}{{ weightUnit }} × {{ set.reps || 0 }}
                  <span v-if="set.rpe" class="ml-1 opacity-70">
                    RPE {{ String(set.rpe).replace("RPE ", "") }}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </NeoPanel>
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  shallowRef,
  computed,
  watch,
  onUnmounted,
  useTemplateRef,
  nextTick,
} from "vue";
import { useI18n } from "vue-i18n";
import { Chart, registerables, type ChartDataset } from "chart.js";
import zoomPlugin from "chartjs-plugin-zoom";
import { getExerciseHistory } from "@/api/data";
import { useUnits } from "@/composables/useUnits";
import {
  historyFromResponse,
  isLoggedSet,
  isWorkingSet,
  type HistoryEntry,
} from "@/utils/exerciseHistory";
import { lockScroll } from "@/utils/scrollLock";
import NeoPanel from "@/components/NeoPanel.vue";
import type { DateLike, Exercise, Intensity, WorkoutSet } from "@/types/domain";
import "chartjs-adapter-date-fns";
import DumbbellLoader from "@/components/DumbbellLoader.vue";

Chart.register(...registerables);

type TimePoint = { x: Date; y: number };
type SeriesKey = Intensity | "untagged";
type Progress = {
  series: Record<SeriesKey, TimePoint[]>;
  first: number;
  last: number;
};
type RangeKey = "1m" | "3m" | "6m" | "1y" | "all";

const DAY = 24 * 60 * 60 * 1000;
const RANGE_DAYS: Record<Exclude<RangeKey, "all">, number> = {
  "1m": 30,
  "3m": 91,
  "6m": 182,
  "1y": 365,
};
type RecentSet = WorkoutSet & {
  intensity: Intensity | null;
  date: DateLike;
  index: number;
};

const props = withDefaults(
  defineProps<{
    /** An exercise list entry or a logged exercise, only these fields are read */
    exercise: Pick<Exercise, "name" | "type">;
    isOpen?: boolean;
  }>(),
  {
    isOpen: false,
  },
);

const emit = defineEmits<{ (e: "close"): void }>();

const { t, d } = useI18n();
const chartCanvas = useTemplateRef<HTMLCanvasElement>("chartCanvas");
const loading = ref(false);
// Every time the exercise was logged, newest first. Read only, so not deep reactive.
const entries = shallowRef<HistoryEntry[]>([]);
// The chart instance is Chart.js's own, Vue must not proxy it
let chart: Chart<"line", TimePoint[]> | null = null;
const activeRange = ref<RangeKey | null>(null);
const { weightUnit, distanceUnit } = useUnits();

// Computed statistics
const totalSets = computed(() =>
  entries.value.reduce(
    (total, entry) => total + entry.sets.filter((s) => s.type !== "warmup").length,
    0,
  ),
);

const personalBest = computed(() => {
  const cardio = props.exercise.type === "cardio";
  let best = 0;
  for (const entry of entries.value) {
    for (const set of entry.sets) {
      const value = (cardio ? set.distance : set.weight) ?? 0;
      if (value > best) best = value;
    }
  }
  if (best <= 0) return t("exercise.stats.noPB");
  return `${best}${cardio ? distanceUnit.value : weightUnit.value}`;
});

const recentSets = computed(() => {
  const sets: RecentSet[] = [];
  // The last 10 times, newest first like the entries
  entries.value.slice(0, 10).forEach((entry) => {
    entry.sets
      .filter((s) => s.type !== "warmup" && isLoggedSet(s))
      .forEach((set, index) => {
        sets.push({ ...set, intensity: entry.intensity, date: entry.date, index });
      });
  });
  return sets;
});

// The best working set of each workout, one series per intensity tag so heavy
// and light days can be compared. Every set on its own zigzags within a day.
const progress = computed<Progress | null>(() => {
  const series: Record<SeriesKey, TimePoint[]> = {
    heavy: [],
    light: [],
    untagged: [],
  };
  let first = Infinity;
  let last = -Infinity;

  // One point per workout and tag, oldest first
  const workouts = new Map<string, { x: Date; best: Partial<Record<SeriesKey, number>> }>();
  for (const entry of [...entries.value].reverse()) {
    const key: SeriesKey = entry.intensity ?? "untagged";
    const id = entry.workoutId ?? entry.date.toISOString();
    let point = workouts.get(id);
    if (!point) {
      point = { x: entry.date, best: {} };
      workouts.set(id, point);
    }
    for (const set of entry.sets.filter(isWorkingSet)) {
      const y =
        props.exercise.type === "cardio"
          ? set.distance
          : set.weight && set.reps
            ? set.weight
            : null;
      if (y && y > (point.best[key] ?? 0)) point.best[key] = y;
    }
  }
  for (const { x, best } of workouts.values()) {
    for (const [key, y] of Object.entries(best) as [SeriesKey, number][]) {
      series[key].push({ x, y });
      first = Math.min(first, x.getTime());
      last = Math.max(last, x.getTime());
    }
  }

  return Number.isFinite(first) ? { series, first, last } : null;
});

// Only offer ranges shorter than the logged history
const ranges = computed<RangeKey[]>(() => {
  const p = progress.value;
  if (!p) return [];
  const span = p.last - p.first;
  return [
    ...(Object.keys(RANGE_DAYS) as Exclude<RangeKey, "all">[]).filter(
      (r) => RANGE_DAYS[r] * DAY < span,
    ),
    "all",
  ];
});

// Pad the ends by a day so the first and last points are not cut in half
function bounds(p: Progress) {
  return { min: p.first - DAY, max: p.last + DAY };
}

function rangeWindow(p: Progress, range: RangeKey) {
  const { min, max } = bounds(p);
  return range === "all"
    ? { min, max }
    : { min: max - RANGE_DAYS[range] * DAY, max };
}

function setRange(range: RangeKey) {
  const p = progress.value;
  if (!p || !chart) return;
  activeRange.value = range;
  chart.zoomScale("x", rangeWindow(p, range), "default");
}

const formatDate = (dateStr: DateLike) => {
  const date = new Date(dateStr);
  return d(date, "short");
};

const closeModal = () => {
  emit("close");
};

const loadData = async () => {
  loading.value = true;
  try {
    const history = historyFromResponse(await getExerciseHistory([props.exercise.name]));
    entries.value = history.get(props.exercise.name) ?? [];
  } catch (error) {
    console.error("Error loading exercise stats:", error);
    entries.value = [];
  } finally {
    loading.value = false;
  }
};

const createChart = async () => {
  destroyChart();
  await nextTick();
  if (!chartCanvas.value || entries.value.length === 0) return;

  const ctx = chartCanvas.value.getContext("2d");

  const p = progress.value;
  if (!p) return;

  const SERIES: Record<SeriesKey, { label: string; color: string }> = {
    heavy: { label: t("exercise.stats.heavy"), color: "#ef4444" },
    light: { label: t("exercise.stats.light"), color: "#0ea5e9" },
    untagged: { label: t("exercise.stats.untagged"), color: "#a855f7" },
  };

  const datasets: ChartDataset<"line", TimePoint[]>[] = (
    Object.entries(p.series) as [SeriesKey, TimePoint[]][]
  )
    .filter(([, data]) => data.length > 0)
    .map(([key, data]) => ({
      label: SERIES[key].label,
      data,
      borderColor: SERIES[key].color,
      backgroundColor: SERIES[key].color + "1a",
      pointBackgroundColor: SERIES[key].color,
      pointRadius: 3,
      borderWidth: 2,
      tension: 0.2,
    }));
  if (datasets.length === 0) return;
  // Only fill the area when there is a single series, overlaps get muddy
  datasets[0]!.fill = datasets.length === 1;

  const isDark = document.documentElement.classList.contains("dark");
  const tickColor = isDark ? "#d4d4d8" : "#52525b";
  const gridColor = isDark
    ? "rgba(212, 212, 216, 0.15)"
    : "rgba(82, 82, 91, 0.15)";

  activeRange.value = ranges.value.includes("3m") ? "3m" : "all";
  const initial = rangeWindow(p, activeRange.value);
  const limits = bounds(p);

  chart = new Chart<"line", TimePoint[]>(ctx!, {
    type: "line",
    data: {
      datasets,
    },
    plugins: [zoomPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: datasets.length > 1,
          labels: { color: tickColor },
        },
        zoom: {
          limits: { x: { ...limits, minRange: 7 * DAY } },
          pan: { enabled: true, mode: "x" },
          zoom: {
            pinch: { enabled: true },
            wheel: { enabled: true, modifierKey: "ctrl" },
            mode: "x",
            onZoomComplete: () => {
              activeRange.value = null;
            },
          },
        },
      },
      scales: {
        x: {
          type: "time",
          min: initial.min,
          max: initial.max,
          time: {
            tooltipFormat: "PP",
            displayFormats: {
              day: "MMM d",
              week: "MMM d",
              month: "MMM yy",
            },
          },
          ticks: {
            color: tickColor,
            maxRotation: 0,
            autoSkipPadding: 12,
          },
          grid: {
            color: gridColor,
          },
        },
        y: {
          grace: "5%",
          ticks: {
            color: tickColor,
            callback: function (value) {
              if (props.exercise.type === "cardio") {
                return value + distanceUnit.value;
              } else {
                return value + weightUnit.value;
              }
            },
          },
          grid: {
            color: gridColor,
          },
        },
      },
    },
  });
};

// Keep the page behind the modal still, panning the chart would drag it along
let releaseScroll: (() => void) | null = null;
function holdScroll(locked: boolean) {
  releaseScroll?.();
  releaseScroll = locked ? lockScroll() : null;
}

function destroyChart() {
  chart?.destroy();
  chart = null;
}

// The chart is made once per opening, after the data has loaded
watch(
  () => props.isOpen,
  async (isOpen) => {
    holdScroll(isOpen);
    if (isOpen) {
      await loadData();
      await nextTick();
      if (props.isOpen) createChart();
    } else {
      destroyChart();
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  holdScroll(false);
  destroyChart();
});
</script>
