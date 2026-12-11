<template>
  <div class="workout-log h-full flex flex-col">
    <!-- Header -->
    <NeoHeader :title="t('workout.title')">
      <template #left>
        <NeoButton
          variant="secondary"
          size="sm"
          class="rounded-full w-10 h-10 !px-0 !py-0"
          :aria-label="t('statistics.open')"
          data-testid="open-statistics"
          @click="router.push({ name: 'statistics' })"
        >
          <template #icon>
            <span class="material-icons">bar_chart</span>
          </template>
        </NeoButton>
      </template>
      <template #right>
        <NeoButton
          variant="primary"
          size="sm"
          class="rounded-full w-10 h-10 !px-0 !py-0"
          :aria-label="t('workout.new')"
          data-testid="add-workout"
          @click="addWorkout"
        >
          <template #icon>
            <span class="material-icons">add</span>
          </template>
        </NeoButton>
      </template>
    </NeoHeader>

    <!-- The plan's next session, one tap from starting it -->
    <div
      v-if="nextPlanned"
      class="mx-4 mt-4 flex items-center justify-between gap-3 bg-white border-3 border-nb-border rounded-xl p-3 shadow-brutal-sm dark:bg-zinc-700 dark:text-white"
      data-testid="next-planned"
    >
      <div class="min-w-0">
        <div class="text-xs font-semibold text-black dark:text-white opacity-70">
          {{ t("plan.nextPlanned") }}
        </div>
        <div class="font-bold text-black dark:text-white truncate">
          {{ nextPlanned.session.label }}
          <span class="font-normal opacity-70">{{ nextPlanned.planName }}</span>
        </div>
      </div>
      <NeoButton
        variant="primary"
        size="sm"
        class="shrink-0"
        :disabled="starting !== null"
        data-testid="start-next-planned"
        @click="start(nextPlanned.session.id)"
      >
        <template #icon>
          <span class="material-icons text-base!">play_arrow</span>
        </template>
        {{
          nextPlanned.session.status === "in_progress"
            ? t("plan.continue")
            : t("plan.start")
        }}
      </NeoButton>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-hidden mt-4">
      <div v-if="loading" class="flex items-center justify-center h-32">
        <div class="text-gray-500">{{ t("workout.loading") }}</div>
      </div>

      <NeoPanel
        v-else-if="flattenedItems.length === 0"
        class="text-center mx-4"
      >
        <div class="text-base font-bold text-black dark:text-white mb-2">
          {{ t("workout.noWorkouts") }}
        </div>
      </NeoPanel>

      <DynamicScroller
        v-else
        :items="flattenedItems"
        :min-item-size="70"
        class="h-full pb-4"
        emit-update
        @update="onScrollerUpdate"
      >
        <template #default="{ item, index, active }">
          <DynamicScrollerItem
            :item="item"
            :active="active"
            :size-dependencies="[item.type]"
            :data-index="index"
            class="px-4"
            :class="item.type === 'header' ? 'pb-5' : 'pb-4'"
          >
            <!--
              Spacing is padding on the item, not margins on its content: the
              scroller measures items both with and without collapsed margins,
              which left some cards touching.
            -->
            <!-- Month header -->
            <div v-if="item.type === 'header'">
              <!-- Clickable month header -->
              <div
                class="flex justify-between items-center bg-nb-overlay p-4 border-3 border-nb-border rounded-xl shadow-brutal dark:bg-zinc-600 cursor-pointer transition-all duration-200 hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:shadow-none active:translate-x-1 active:translate-y-1"
                @click="toggleMonthExpansion(item.monthYear)"
              >
                <div class="flex items-center space-x-2">
                  <div class="text-base font-bold text-black dark:text-white">
                    {{ item.monthYear }}
                  </div>
                  <span
                    class="material-icons text-black dark:text-white transition-transform duration-200"
                    :class="{ 'rotate-180': isMonthExpanded(item.monthYear) }"
                  >
                    expand_more
                  </span>
                </div>
                <div
                  class="bg-purple-300 text-black px-3 py-1.5 border-2 border-nb-border rounded-md text-xs font-semibold shadow-brutal-sm"
                >
                  {{ t("workout.workoutCount", { count: item.count }) }}
                </div>
              </div>

              <!-- Calendar Grid -->
              <MonthCalendar
                v-if="isMonthExpanded(item.monthYear)"
                :month-year="item.monthYear"
                :workouts="
                  groupedWorkouts.find((g) => g.monthYear === item.monthYear)
                    ?.workouts || []
                "
              />
            </div>

            <!-- Workout item -->
            <div
              v-else
              class="bg-white border-3 border-black dark:bg-zinc-700 dark:text-white rounded-xl p-5 cursor-pointer shadow-brutal transition-all duration-200 hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:shadow-none active:translate-x-1 active:translate-y-1"
              @click="editWorkout(item.id!)"
            >
              <div class="flex justify-between items-start mb-4">
                <div
                  class="bg-purple-300 text-black px-2.5 py-1.5 border-2 border-nb-border rounded-md text-xs font-semibold shadow-brutal-sm"
                >
                  {{ formatWorkoutDate(item.started) }}
                </div>
                <div class="flex items-center gap-2">
                  <div
                    v-if="item.ended"
                    class="bg-nb-overlay text-black px-2.5 py-1.5 border-2 border-nb-border rounded-md text-xs font-semibold shadow-brutal-sm"
                  >
                    {{ getWorkoutDuration(item) }}
                  </div>
                  <button
                    :title="t('workout.duplicate')"
                    :aria-label="t('workout.duplicate')"
                    class="flex items-center justify-center bg-purple-300 text-black w-8 h-8 p-2 border-2 border-nb-border rounded-md shadow-brutal-sm transition-all duration-200 hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 active:shadow-none active:translate-x-0.5 active:translate-y-0.5"
                    @click.stop="duplicateWorkout(item)"
                  >
                    <span class="material-icons text-base!">content_copy</span>
                  </button>
                </div>
              </div>
              <div class="text-lg font-bold dark:text-white text-black mb-2">
                {{ item.name }}
              </div>
              <div
                class="text-sm dark:text-white text-black opacity-80 leading-relaxed"
              >
                <div
                  v-for="(exerciseSummary, summaryIndex) in getWorkoutSummary(item)"
                  :key="summaryIndex"
                  class="leading-snug"
                >
                  {{ exerciseSummary }}
                </div>
              </div>
            </div>
          </DynamicScrollerItem>
        </template>
      </DynamicScroller>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, onMounted, computed } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useHead } from "@unhead/vue";
import { DynamicScroller, DynamicScrollerItem } from "vue3-virtual-scroller";
import { getWorkout, getWorkoutSummaries, saveWorkout } from "@/api/data";
import { getQueue } from "@/api/plans";
import { usePlanSession } from "@/composables/usePlanSession";
import { copyExercise } from "@/utils/copyExercise";
import { useToast } from "@/composables/useToast";
import { useUnits } from "@/composables/useUnits";
import NeoButton from "@/components/NeoButton.vue";
import NeoHeader from "@/components/NeoHeader.vue";
import NeoPanel from "@/components/NeoPanel.vue";
import MonthCalendar from "@/components/MonthCalendar.vue";
import type {
  DateLike,
  Id,
  QueueEntry,
  Workout,
  WorkoutSet,
  WorkoutSummary,
} from "@/types/domain";

interface MonthGroup {
  monthYear: string;
  workouts: WorkoutSummary[];
  sortDate: Date;
}

interface HeaderItem {
  id: string;
  type: "header";
  monthYear: string;
  count: number;
}

type WorkoutItem = WorkoutSummary & { type: "workout" };

/** Rows of the virtual scroller, a month header or a workout */
type LogItem = HeaderItem | WorkoutItem;

const router = useRouter();
const { t, d } = useI18n();
const { showError } = useToast();
const { start, starting } = usePlanSession();
const { distanceUnit } = useUnits();

// Set page title
useHead({
  title: () => t("workout.title"),
});
// Workouts in brief, newest first, a page at a time. Read only.
const workouts = shallowRef<WorkoutSummary[]>([]);
const loading = ref(true);
const loadingMore = ref(false);
// Where the next page starts, undefined once everything is loaded
let nextCursor: string | undefined;
// Workouts from here on are loaded already, see loadPage
let loadedFrom: Date | undefined;

const PAGE_SIZE = 50;
const expandedMonths = ref(new Set<string>());
const nextPlanned = ref<QueueEntry | null>(null);

/**
 * Group workouts by month and year
 */
const groupedWorkouts = computed<MonthGroup[]>(() => {
  const groups: Record<string, MonthGroup> = {};

  workouts.value.forEach((workout) => {
    const date = new Date(workout.started);
    const monthYear = d(date, "month");

    let group = groups[monthYear];
    if (!group) {
      group = {
        monthYear,
        workouts: [],
        sortDate: date,
      };
      groups[monthYear] = group;
    } else {
      // Update sortDate to ensure it's the newest date in this group
      if (date > group.sortDate) {
        group.sortDate = date;
      }
    }

    group.workouts.push(workout);
  });

  // Sort groups by date (newest first) and workouts within groups by date (newest first)
  return Object.values(groups)
    .sort((a, b) => b.sortDate.getTime() - a.sortDate.getTime())
    .map((group) => ({
      ...group,
      workouts: group.workouts.sort(
        (a, b) =>
          new Date(b.started).getTime() - new Date(a.started).getTime(),
      ),
    }));
});

/**
 * Flatten grouped workouts for virtual scrolling
 */
const flattenedItems = computed<LogItem[]>(() => {
  const items: LogItem[] = [];

  groupedWorkouts.value.forEach((group) => {
    // Add month header
    items.push({
      id: `header-${group.monthYear}`,
      type: "header",
      monthYear: group.monthYear,
      count: group.workouts.length,
    });

    // Add workouts
    group.workouts.forEach((workout) => {
      items.push({
        ...workout,
        type: "workout",
      });
    });
  });

  return items;
});

/**
 * Load the next page of workouts. A page ends in the middle of a month, so
 * the rest of that month comes along and its header counts every workout.
 * The following page then starts before that month.
 */
async function loadPage() {
  const page = await getWorkoutSummaries({
    cursor: nextCursor,
    to: loadedFrom,
    limit: PAGE_SIZE,
  });
  let loaded = page.workouts;
  nextCursor = page.next;
  const last = loaded.at(-1);
  if (nextCursor && last) {
    const started = new Date(last.started);
    const monthStart = new Date(started.getFullYear(), started.getMonth(), 1);
    let cursor: string | undefined = nextCursor;
    while (cursor) {
      const rest = await getWorkoutSummaries({ cursor, from: monthStart, limit: 500 });
      loaded = [...loaded, ...rest.workouts];
      cursor = rest.next;
    }
    loadedFrom = monthStart;
  }
  workouts.value = [...workouts.value, ...loaded];
}

/**
 * Load the first page of workouts
 */
async function loadWorkouts() {
  try {
    loading.value = true;
    nextCursor = undefined;
    loadedFrom = undefined;
    workouts.value = [];
    await loadPage();
  } catch (error) {
    console.error(t("workout.loadError"), error);
  } finally {
    loading.value = false;
  }
}

/**
 * Load more workouts as the end of the list comes into view
 */
async function loadMore() {
  if (!nextCursor || loadingMore.value || loading.value) return;
  try {
    loadingMore.value = true;
    await loadPage();
  } catch (error) {
    console.error(t("workout.loadError"), error);
  } finally {
    loadingMore.value = false;
  }
}

function onScrollerUpdate(_start: number, end: number) {
  if (end >= flattenedItems.value.length - 5) loadMore();
}

/**
 * Toggle month calendar expansion
 */
function toggleMonthExpansion(monthYear: string) {
  if (expandedMonths.value.has(monthYear)) {
    expandedMonths.value.delete(monthYear);
  } else {
    expandedMonths.value.add(monthYear);
  }
}

/**
 * Check if month is expanded
 */
function isMonthExpanded(monthYear: string): boolean {
  return expandedMonths.value.has(monthYear);
}

/**
 * Navigate to add new workout
 */
function addWorkout() {
  router.push({ name: "workout-edit" });
}

/**
 * Navigate to edit existing workout
 */
function editWorkout(id: Id) {
  router.push({ name: "workout-edit", params: { id } });
}

/**
 * Create a fresh, empty set
 */
function createNewSet(): WorkoutSet {
  return {
    type: "regular",
    weight: null,
    distance: null,
    reps: null,
    time: "",
    rpe: null,
    arm: "",
    notes: "",
  };
}

/**
 * Quickly duplicate a workout and open the copy for editing
 */
async function duplicateWorkout(summary: WorkoutSummary) {
  const workout = await getWorkout(summary.id).catch((error) => {
    console.error("Error loading the workout to duplicate:", error);
    return undefined;
  });
  if (!workout) {
    showError(t("workout.duplicateError"));
    return;
  }
  const duplicatedWorkout: Workout = {
    name: workout.name || "",
    started: new Date(),
    ended: null,
    notes: workout.notes,
    exercises: (workout.exercises || []).map((exercise) =>
      copyExercise(exercise, [createNewSet()]),
    ),
  };

  try {
    const saved = await saveWorkout(duplicatedWorkout);
    router.push({ name: "workout-edit", params: { id: saved.id! } });
  } catch (error) {
    console.error("Error duplicating workout:", error);
    showError(t("workout.duplicateError"));
  }
}

/**
 * Format workout date for display
 */
function formatWorkoutDate(date: DateLike): string {
  const workoutDate = new Date(date);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (workoutDate.toDateString() === today.toDateString()) {
    return t("common.today");
  } else if (workoutDate.toDateString() === yesterday.toDateString()) {
    return t("common.yesterday");
  } else {
    return d(workoutDate, "short");
  }
}

/**
 * Get workout summary (exercises and sets)
 * @returns Array of exercise summary strings
 */
function getWorkoutSummary(workout: WorkoutSummary): string[] {
  const summaries = workout.exercises
    // Exercises with no working set logged are left out
    .filter((exercise) => exercise.sets > 0)
    .map((exercise) => {
      // Cardio and holds read as time spent, and distance covered when logged
      const timed = exercise.type === "cardio" || exercise.displayType === "time";
      if (timed && exercise.totalSeconds > 0) {
        const amount = [
          formatSeconds(exercise.totalSeconds),
          ...(exercise.totalDistance > 0
            ? [`${Math.round(exercise.totalDistance * 100) / 100} ${distanceUnit.value}`]
            : []),
        ].join(", ");
        return t("workout.summary.timed", { amount, exerciseName: exercise.name });
      }
      return t("workout.summary.singleExercise", {
        totalSets: exercise.sets,
        exerciseName: exercise.name,
      });
    });
  return summaries.length > 0 ? summaries : [t("workout.summary.noExercises")];
}

/**
 * Seconds as "1h 30m", "45m", "1m 30s" or "45s"
 */
function formatSeconds(total: number): string {
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}${t("common.duration.hours")}`);
  if (minutes > 0) parts.push(`${minutes}${t("common.duration.minutes")}`);
  // Seconds only matter under ten minutes
  if (seconds > 0 && total < 600) parts.push(`${seconds}${t("common.duration.seconds")}`);
  return parts.join(" ") || `0${t("common.duration.seconds")}`;
}

/**
 * Get workout duration as localized string
 * @returns Duration string like "3h 30m" or null
 */
function getWorkoutDuration(
  workout: Pick<WorkoutSummary, "started" | "ended">,
): string | null {
  if (!workout.started || !workout.ended) {
    return null;
  }

  const start = new Date(workout.started);
  const end = new Date(workout.ended);
  const diffMs = end.getTime() - start.getTime();
  const diffMins = Math.round(diffMs / (1000 * 60));

  if (diffMins <= 0) {
    return null;
  }

  const hours = Math.floor(diffMins / 60);
  const minutes = diffMins % 60;

  if (hours > 0 && minutes > 0) {
    return `${hours}${t("common.duration.hours")} ${minutes}${t(
      "common.duration.minutes",
    )}`;
  } else if (hours > 0) {
    return `${hours}${t("common.duration.hours")}`;
  } else {
    return `${minutes}${t("common.duration.minutes")}`;
  }
}

/**
 * Load the next session of the active plans, if there is one
 */
async function loadNextPlanned() {
  try {
    nextPlanned.value = (await getQueue())[0] ?? null;
  } catch (error) {
    console.error("Error loading the plan queue:", error);
  }
}

onMounted(() => {
  loadWorkouts();
  loadNextPlanned();
});
</script>

<style scoped>
/* Virtual scroller styling */
:deep(.virtual-list) {
  height: 100%;
}

:deep(.virtual-list-item) {
  padding-bottom: 0.5rem;
}
</style>
