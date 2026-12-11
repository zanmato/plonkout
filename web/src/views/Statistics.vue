<template>
  <div class="statistics flex-1 flex flex-col">
    <!-- Header -->
    <NeoHeader :title="t('statistics.title')">
      <template #left>
        <NeoButton variant="primary" size="header" data-testid="back-button" @click="router.push({ name: 'log' })">
          <template #icon>
            <span class="material-icons">arrow_back</span>
          </template>
        </NeoButton>
      </template>
    </NeoHeader>

    <!-- Content -->
    <div class="flex-1">
      <!-- Overview or records -->
      <div class="grid grid-cols-2 gap-2 px-4 pt-4" role="tablist">
        <NeoButton
          v-for="option in VIEWS"
          :key="option"
          :variant="view === option ? 'primary' : 'secondary'"
          role="tab"
          :aria-selected="view === option"
          :data-testid="`view-${option}`"
          @click="setView(option)"
        >
          {{ t(`statistics.views.${option}`) }}
        </NeoButton>
      </div>

      <div v-if="view === 'records'" class="p-4">
        <RecordsList @open="openStats" />
      </div>

      <div v-show="view === 'overview'">
      <div v-if="loading" class="flex items-center justify-center py-12">
        <DumbbellLoader :label="t('statistics.loading')" />
      </div>

      <NeoPanel v-else-if="workouts.length === 0" class="text-center py-8 m-4">
        <div class="text-base font-bold text-black dark:text-white mb-2">
          {{ t("statistics.noData") }}
        </div>
      </NeoPanel>

      <div v-else class="p-4 space-y-6">
        <!-- Overview Stats -->
        <div class="grid grid-cols-2 gap-4">
          <NeoPanel class="text-center">
            <div class="text-2xl font-black text-black dark:text-white">
              {{ totalWorkouts }}
            </div>
            <div class="text-sm text-black dark:text-white opacity-70">
              {{ t("statistics.cards.totalWorkouts") }}
            </div>
          </NeoPanel>
          <NeoPanel class="text-center">
            <div class="text-2xl font-black text-black dark:text-white">
              {{ averageWorkoutTime }}
            </div>
            <div class="text-sm text-black dark:text-white opacity-70">
              {{ t("statistics.cards.avgDuration") }}
            </div>
          </NeoPanel>
          <NeoPanel class="text-center">
            <div class="text-2xl font-black text-black dark:text-white">
              {{ totalSets }}
            </div>
            <div class="text-sm text-black dark:text-white opacity-70">
              {{ t("statistics.cards.totalSets") }}
            </div>
          </NeoPanel>
          <NeoPanel class="text-center">
            <div class="text-2xl font-black text-black dark:text-white">
              {{ uniqueExercises }}
            </div>
            <div class="text-sm text-black dark:text-white opacity-70">
              {{ t("statistics.cards.exercisesUsed") }}
            </div>
          </NeoPanel>
        </div>

        <!-- Workouts per Month Chart -->
        <NeoPanel>
          <h3 class="text-xl font-semibold text-black dark:text-white mb-2">
            {{ t("statistics.charts.workoutsPerMonth") }}
          </h3>
          <div class="h-64">
            <canvas ref="workoutsChartCanvas"></canvas>
          </div>
        </NeoPanel>

        <!-- Workout Duration Chart -->
        <NeoPanel>
          <h3 class="text-xl font-semibold text-black dark:text-white mb-2">
            {{ t("statistics.charts.durationTrends") }}
          </h3>
          <div class="h-64">
            <canvas ref="durationChartCanvas"></canvas>
          </div>
        </NeoPanel>

        <!-- Most Used Exercises -->
        <NeoPanel>
          <h3 class="text-xl font-semibold text-black dark:text-white mb-2">
            {{ t("statistics.charts.mostUsedExercises") }}
          </h3>
          <div class="space-y-3">
            <div
              v-for="(exercise, index) in topExercises"
              :key="exercise.name"
              class="flex items-center justify-between"
            >
              <div class="flex items-center space-x-3">
                <div
                  class="w-8 h-8 bg-nb-main rounded-full flex items-center justify-center text-sm font-bold text-white border-2 border-nb-border shadow-brutal-sm"
                >
                  {{ index + 1 }}
                </div>
                <div>
                  <div class="font-bold text-black dark:text-white">
                    {{ exercise.name }}
                  </div>
                  <div class="text-sm text-black dark:text-white opacity-70">
                    {{ exercise.muscleGroup }}
                  </div>
                </div>
              </div>
              <div class="text-right">
                <div class="font-bold text-black dark:text-white">
                  {{ exercise.count }}
                </div>
                <div class="text-sm text-black dark:text-white opacity-70">
                  {{ t("statistics.charts.workouts") }}
                </div>
              </div>
            </div>
          </div>
        </NeoPanel>

        <!-- Exercise Volume Chart -->
        <NeoPanel>
          <h3 class="text-xl font-semibold text-black dark:text-white mb-2">
            {{ t("statistics.charts.exerciseVolume") }}
          </h3>
          <div class="h-64">
            <canvas ref="volumeChartCanvas"></canvas>
          </div>
        </NeoPanel>
      </div>
      </div>
    </div>

    <!-- An exercise's own stats, from its records -->
    <ExerciseStats
      v-if="statsFor"
      :exercise="statsFor"
      :is-open="true"
      @close="closeStats"
    />
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  shallowRef,
  onMounted,
  onUnmounted,
  computed,
  nextTick,
  useTemplateRef,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useHead } from "@unhead/vue";
import { Chart, registerables } from "chart.js";
import { getAllWorkoutSummaries } from "@/api/data";
import type { DateLike, WorkoutSummary } from "@/types/domain";
import NeoHeader from "@/components/NeoHeader.vue";
import NeoPanel from "@/components/NeoPanel.vue";
import NeoButton from "@/components/NeoButton.vue";
import RecordsList from "@/components/RecordsList.vue";
import ExerciseStats from "@/components/ExerciseStats.vue";
import "chartjs-adapter-date-fns";
import DumbbellLoader from "@/components/DumbbellLoader.vue";

Chart.register(...registerables);

interface ExerciseUsage {
  name: string;
  muscleGroup: string;
  count: number;
}

type EndedWorkout = WorkoutSummary & { ended: DateLike };

const { t, d } = useI18n();
const router = useRouter();
// Every workout in brief, read only
const workouts = shallowRef<WorkoutSummary[]>([]);
const loading = ref(true);

// Set page title
useHead({
  title: () => t("statistics.title"),
});

const workoutsChartCanvas =
  useTemplateRef<HTMLCanvasElement>("workoutsChartCanvas");
const durationChartCanvas =
  useTemplateRef<HTMLCanvasElement>("durationChartCanvas");
const volumeChartCanvas = useTemplateRef<HTMLCanvasElement>("volumeChartCanvas");

const isDark = document.documentElement.classList.contains("dark");
const textColor = isDark ? "#ffffff" : "#000000";

let workoutsChart: Chart<"bar", number[], string> | null = null;
let durationChart: Chart<"line", number[], string> | null = null;
let volumeChart: Chart<"doughnut", number[], string> | null = null;

/**
 * True for workouts with both a start and an end time
 */
function hasDuration(workout: WorkoutSummary): workout is EndedWorkout {
  return Boolean(workout.started && workout.ended);
}

/**
 * Minutes between start and end of a workout
 */
function durationMinutes(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60));
}

/**
 * Total number of workouts
 */
const totalWorkouts = computed(() => workouts.value.length);

/**
 * Average workout duration in minutes
 */
const averageWorkoutTime = computed(() => {
  const durations = workouts.value
    .filter(hasDuration)
    .map((w) => {
      const start = new Date(w.started);
      const end = new Date(w.ended);
      return durationMinutes(start, end);
    })
    .filter((d) => d > 0);

  if (durations.length === 0) return "-";

  const avg = Math.round(
    durations.reduce((sum, d) => sum + d, 0) / durations.length
  );
  const hours = Math.floor(avg / 60);
  const minutes = avg % 60;

  if (hours > 0 && minutes > 0) {
    return `${hours}${t("common.duration.hours")} ${minutes}${t(
      "common.duration.minutes"
    )}`;
  } else if (hours > 0) {
    return `${hours}${t("common.duration.hours")}`;
  } else {
    return `${minutes}${t("common.duration.minutes")}`;
  }
});

/**
 * Total number of working sets across all workouts
 */
const totalSets = computed(() =>
  workouts.value.reduce(
    (total, workout) =>
      total + workout.exercises.reduce((sum, exercise) => sum + exercise.sets, 0),
    0,
  ),
);

/**
 * Number of unique exercises used
 */
const uniqueExercises = computed(() => {
  const exerciseNames = new Set<string>();
  workouts.value.forEach((workout) => {
    if (workout.exercises) {
      workout.exercises.forEach((exercise) => {
        exerciseNames.add(exercise.name);
      });
    }
  });
  return exerciseNames.size;
});

/**
 * Top 5 most used exercises
 */
const topExercises = computed<ExerciseUsage[]>(() => {
  const exerciseCounts: Record<string, ExerciseUsage> = {};

  workouts.value.forEach((workout) => {
    if (workout.exercises) {
      workout.exercises.forEach((exercise) => {
        let usage = exerciseCounts[exercise.name];
        if (!usage) {
          usage = {
            name: exercise.name,
            muscleGroup:
              exercise.muscleGroup || t("exercise.selector.defaultMuscleGroup"),
            count: 0,
          };
          exerciseCounts[exercise.name] = usage;
        }
        usage.count++;
      });
    }
  });

  return Object.values(exerciseCounts)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
});

/**
 * Load workouts from database
 */
async function loadWorkouts() {
  try {
    loading.value = true;
    // Statistics shows no record stars, so skip working them out
    workouts.value = await getAllWorkoutSummaries({ records: false });

    // Charts will be created automatically by watchers when canvases become available
  } catch (error) {
    console.error(t("statistics.loadError"), error);
  } finally {
    loading.value = false;
  }
}

// Track which charts have been created
const chartsCreated = ref({
  workouts: false,
  duration: false,
  volume: false,
});

// Watch each canvas template ref and create chart when available
watch(
  workoutsChartCanvas,
  (canvas) => {
    if (canvas && !chartsCreated.value.workouts && workouts.value.length >= 0) {
      console.log("Workouts chart canvas available, creating chart...");
      const success = createWorkoutsChart();
      if (success) {
        chartsCreated.value.workouts = true;
      }
    }
  },
  { immediate: true }
);

watch(
  durationChartCanvas,
  (canvas) => {
    if (canvas && !chartsCreated.value.duration && workouts.value.length >= 0) {
      console.log("Duration chart canvas available, creating chart...");
      const success = createDurationChart();
      if (success) {
        chartsCreated.value.duration = true;
      }
    }
  },
  { immediate: true }
);

watch(
  volumeChartCanvas,
  (canvas) => {
    if (canvas && !chartsCreated.value.volume && workouts.value.length >= 0) {
      console.log("Volume chart canvas available, creating chart...");
      const success = createVolumeChart();
      if (success) {
        chartsCreated.value.volume = true;
      }
    }
  },
  { immediate: true }
);

// Also watch for workout data changes to recreate charts if needed
watch(
  workouts,
  () => {
    // Reset chart creation flags and recreate charts
    chartsCreated.value.workouts = false;
    chartsCreated.value.duration = false;
    chartsCreated.value.volume = false;

    nextTick(() => {
      // Trigger chart recreation by re-checking canvases
      if (workoutsChartCanvas.value) {
        const success = createWorkoutsChart();
        if (success) chartsCreated.value.workouts = true;
      }
      if (durationChartCanvas.value) {
        const success = createDurationChart();
        if (success) chartsCreated.value.duration = true;
      }
      if (volumeChartCanvas.value) {
        const success = createVolumeChart();
        if (success) chartsCreated.value.volume = true;
      }
    });
  },
);

/**
 * Create workouts per month chart
 */
function createWorkoutsChart() {
  if (!workoutsChartCanvas.value) {
    console.warn("Workouts chart canvas not found");
    return false;
  }

  // Destroy existing chart if it exists
  if (workoutsChart) {
    workoutsChart.destroy();
  }

  const monthCounts: Record<string, number> = {};

  workouts.value.forEach((workout) => {
    const date = new Date(workout.started);
    const monthKey = `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, "0")}`;
    monthCounts[monthKey] = (monthCounts[monthKey] || 0) + 1;
  });

  const labels = Object.keys(monthCounts).sort().slice(-6); // Last 6 months
  const data = labels.map((label) => monthCounts[label] || 0);

  // If no data, create a chart with sample data to show the structure
  if (labels.length === 0) {
    const currentDate = new Date();
    const currentMonth = `${currentDate.getFullYear()}-${String(
      currentDate.getMonth() + 1
    ).padStart(2, "0")}`;
    labels.push(currentMonth);
    data.push(0);
  }

  try {
    workoutsChart = new Chart(workoutsChartCanvas.value, {
      type: "bar",
      data: {
        labels: labels.map((label) => {
          const [year, month] = label.split("-");
          const date = new Date(Number(year), Number(month) - 1);
          return d(date, "month");
        }),
        datasets: [
          {
            label: t("statistics.charts.workouts"),
            data: data,
            backgroundColor: "rgba(136, 170, 238, 0.6)",
            borderColor: "rgb(136, 170, 238)",
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
          },
        },
        scales: {
          x: {
            ticks: {
              color: textColor,
            },
          },
          y: {
            beginAtZero: true,
            ticks: {
              stepSize: 1,
              color: textColor,
            },
          },
        },
      },
    });
    return true;
  } catch (error) {
    console.error("Error creating workouts chart:", error);
    return false;
  }
}

/**
 * Create workout duration trend chart
 */
function createDurationChart() {
  if (!durationChartCanvas.value) {
    console.warn("Duration chart canvas not found");
    return false;
  }

  // Destroy existing chart if it exists
  if (durationChart) {
    durationChart.destroy();
  }

  // The 10 newest workouts with a duration, oldest first. The list is newest first.
  const recentWorkouts = workouts.value
    .filter(hasDuration)
    .slice(0, 10)
    .reverse()
    .map((w) => {
      const start = new Date(w.started);
      const end = new Date(w.ended);
      const duration = durationMinutes(start, end);
      return {
        date: d(start, "short"),
        duration: duration > 0 ? duration : 0,
      };
    });

  // If no data, show placeholder
  let labels: string[];
  let data: number[];

  if (recentWorkouts.length === 0) {
    labels = [t("statistics.noData")];
    data = [0];
  } else {
    labels = recentWorkouts.map((w) => w.date);
    data = recentWorkouts.map((w) => w.duration);
  }

  try {
    durationChart = new Chart(durationChartCanvas.value, {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: t("statistics.charts.duration"),
            data: data,
            borderColor: "rgb(77, 144, 254)",
            backgroundColor: "rgba(77, 144, 254, 0.1)",
            borderWidth: 2,
            fill: true,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
          },
        },
        scales: {
          x: {
            ticks: {
              color: textColor,
            },
          },
          y: {
            beginAtZero: true,
            ticks: {
              color: textColor,
            },
            title: {
              display: true,
              text: t("statistics.charts.minutes"),
              color: textColor,
            },
          },
        },
      },
    });
    return true;
  } catch (error) {
    console.error("Error creating duration chart:", error);
    return false;
  }
}

/**
 * Create exercise volume chart
 */
function createVolumeChart() {
  if (!volumeChartCanvas.value) {
    console.warn("Volume chart canvas not found");
    return false;
  }

  // Destroy existing chart if it exists
  if (volumeChart) {
    volumeChart.destroy();
  }

  const exerciseVolume: Record<string, number> = {};

  workouts.value.forEach((workout) => {
    if (workout.exercises) {
      workout.exercises.forEach((exercise) => {
        exerciseVolume[exercise.name] =
          (exerciseVolume[exercise.name] || 0) + exercise.volume;
      });
    }
  });

  const topVolumeExercises = Object.entries(exerciseVolume)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  // If no data, show placeholder
  let labels: string[];
  let data: number[];
  let backgroundColor: string[];

  if (topVolumeExercises.length === 0) {
    labels = [t("statistics.noData")];
    data = [1];
    backgroundColor = ["rgba(136, 170, 238, 0.3)"];
  } else {
    labels = topVolumeExercises.map(([name]) => name);
    data = topVolumeExercises.map(([, volume]) => volume);
    backgroundColor = [
      "rgba(136, 170, 238, 0.8)",
      "rgba(77, 144, 254, 0.8)",
      "rgba(168, 85, 247, 0.8)",
      "rgba(249, 115, 22, 0.8)",
      "rgba(239, 68, 68, 0.8)",
    ];
  }

  try {
    volumeChart = new Chart(volumeChartCanvas.value, {
      type: "doughnut",
      data: {
        labels: labels,
        datasets: [
          {
            data: data,
            backgroundColor: backgroundColor,
            borderColor: "#000000",
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              padding: 15,
              usePointStyle: true,
              color: textColor,
              font: {
                family: "DM Sans",
                weight: 600,
              },
            },
          },
        },
      },
    });
    return true;
  } catch (error) {
    console.error("Error creating volume chart:", error);
    return false;
  }
}

/**
 * Cleanup charts on unmount
 */
function destroyCharts() {
  if (workoutsChart) {
    workoutsChart.destroy();
    workoutsChart = null;
  }
  if (durationChart) {
    durationChart.destroy();
    durationChart = null;
  }
  if (volumeChart) {
    volumeChart.destroy();
    volumeChart = null;
  }
}

// Overview or records, kept in the address so a link and back return to it
const VIEWS = ["overview", "records"] as const;
type View = (typeof VIEWS)[number];
const route = useRoute();
const view = ref<View>(route.query.view === "records" ? "records" : "overview");

function setView(next: View) {
  view.value = next;
  router.replace({ query: next === "records" ? { view: "records" } : {} });
}

// The exercise whose stats are open, in the address too so Back closes them
// rather than leaving Statistics
const statsName = (query: typeof route.query) => (typeof query.stats === "string" && query.stats) || null;
const statsFor = ref<{ name: string; type: "strength" } | null>(
  statsName(route.query) ? { name: statsName(route.query)!, type: "strength" } : null,
);
let statsPushed = false;

function openStats(name: string) {
  statsFor.value = { name, type: "strength" };
  statsPushed = true;
  router.push({ query: { ...route.query, view: "records", stats: name } });
}

function closeStats() {
  statsFor.value = null;
  if (statsPushed) {
    statsPushed = false;
    router.back();
  } else if (statsName(route.query)) {
    const { stats: _, ...rest } = route.query;
    router.replace({ query: rest });
  }
}

// A link or Back to the same page with another view switches to it
watch(
  () => route.query.view,
  (next) => {
    view.value = next === "records" ? "records" : "overview";
  },
);

// Back, or forward again, follows the address
watch(
  () => route.query.stats,
  () => {
    const name = statsName(route.query);
    if (!name) statsPushed = false;
    statsFor.value = name ? { name, type: "strength" } : null;
  },
);

onMounted(() => {
  loadWorkouts();
});

onUnmounted(() => {
  destroyCharts();
});
</script>
