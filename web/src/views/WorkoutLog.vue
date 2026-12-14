<template>
  <div class="workout-log flex-1 flex flex-col">
    <!-- Header -->
    <NeoHeader :title="t('workout.title')">
      <template #left>
        <NeoButton
          variant="secondary"
          size="header"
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
          size="header"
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

    <!--
      The plan's next session, one tap from starting it. A tap anywhere else
      on the card opens the Plan tab. For the keyboard the chevron is that
      button, apart from Start.
    -->
    <div
      v-if="nextPlanned"
      role="group"
      :aria-label="t('plan.nextPlanned')"
      class="mx-4 mt-4 flex items-center justify-between gap-3 bg-white border-3 border-nb-border rounded-xl p-3 shadow-brutal-sm cursor-pointer dark:bg-zinc-700 dark:text-white"
      data-testid="next-planned"
      @click="openPlan"
    >
      <div class="min-w-0 flex-1">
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
        @click.stop="start(nextPlanned.session.id)"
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
      <button
        type="button"
        class="shrink-0 -ml-1 flex items-center justify-center w-8 h-10 rounded-md text-black dark:text-white opacity-60 focus-visible:outline-2 focus-visible:outline-purple-500"
        :aria-label="t('plan.openNext', { session: nextPlanned.session.label, plan: nextPlanned.planName })"
        data-testid="open-plan"
        @click.stop="openPlan"
      >
        <span class="material-icons" aria-hidden="true">chevron_right</span>
      </button>
    </div>

    <!-- Content -->
    <div class="flex-1 mt-4">
      <div v-if="loading" class="flex items-center justify-center py-12">
        <DumbbellLoader :label="t('workout.loading')" />
      </div>

      <NeoPanel
        v-else-if="workouts.length === 0"
        class="text-center mx-4"
      >
        <div class="text-base font-bold text-black dark:text-white mb-2">
          {{ t("workout.noWorkouts") }}
        </div>
      </NeoPanel>

      <DynamicScroller
        v-else
        ref="scroller"
        :items="flattenedItems"
        :min-item-size="70"
        page-mode
        class="pb-4"
      >
        <template #default="{ item, index, active }">
          <DynamicScrollerItem
            :item="item"
            :active="active"
            :size-dependencies="[item.type]"
            :data-index="index"
            :data-anchor="item.id"
            class="px-4"
            :class="item.type === 'header' ? 'pb-5' : 'pb-4'"
          >
            <!--
              Spacing is padding on the item, not margins on its content: the
              scroller measures items both with and without collapsed margins,
              which left some cards touching.
            -->
            <!-- The training graph -->
            <TrainingCard
              v-if="item.type === 'graph'"
              :graph="graph!"
              @open="editWorkout"
            />

            <!-- Month header, a divider that folds the month -->
            <button
              v-else-if="item.type === 'header'"
              type="button"
              class="w-full flex items-center gap-2 pt-1 text-left text-black dark:text-white"
              :aria-expanded="!isMonthCollapsed(item.monthYear)"
              :data-testid="`month-${item.monthYear}`"
              @click="toggleMonth(item.monthYear)"
            >
              <span class="text-xs font-extrabold tracking-widest uppercase">{{ item.monthYear }}</span>
              <span class="flex-1 h-px bg-zinc-300 dark:bg-zinc-600" data-testid="month-rule" />
              <span class="text-xs font-semibold opacity-70">{{ t("workout.workoutCount", { count: item.count }) }}</span>
              <span
                class="material-icons opacity-70 transition-transform duration-200"
                :class="{ '-rotate-90': isMonthCollapsed(item.monthYear) }"
              >expand_more</span>
            </button>

            <!-- Workout item -->
            <div
              v-else
              class="bg-white border-3 border-black dark:bg-zinc-700 dark:text-white rounded-xl p-5 cursor-pointer shadow-brutal transition-all duration-200 hover:shadow-none hover:translate-x-1 hover:translate-y-1 active:shadow-none active:translate-x-1 active:translate-y-1"
              @click="editWorkout(item.id!)"
            >
              <!--
                When and how long as plain text: only the duplicate button
                has a shadow, since only it can be pressed
              -->
              <div class="flex justify-between items-center gap-3 h-9">
                <div class="flex items-baseline gap-2 min-w-0" data-testid="workout-when">
                  <span class="text-[13px] font-bold text-purple-700 dark:text-purple-300 whitespace-nowrap">
                    {{ weekdayDate(new Date(item.started), formatLocale, now) }}
                  </span>
                  <span class="text-xs font-bold opacity-70 tabular-nums">
                    {{ startTime(new Date(item.started), formatLocale) }}
                  </span>
                </div>
                <div class="flex items-center gap-3 shrink-0">
                  <span
                    v-if="getWorkoutDuration(item)"
                    class="flex items-center gap-1 text-xs font-bold opacity-70"
                    data-testid="workout-duration"
                  >
                    <span class="material-icons text-base!" aria-hidden="true">timer</span>
                    {{ getWorkoutDuration(item) }}
                  </span>
                  <button
                    :title="t('workout.duplicate')"
                    :aria-label="t('workout.duplicate')"
                    class="flex items-center justify-center bg-purple-300 text-black w-9 h-9 border-2 border-nb-border rounded-md shadow-brutal-sm transition-all duration-200 hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 active:shadow-none active:translate-x-0.5 active:translate-y-0.5"
                    @click.stop="duplicateWorkout(item)"
                  >
                    <span class="material-icons text-xl!">content_copy</span>
                  </button>
                </div>
              </div>
              <div class="mt-1.5 text-lg font-bold dark:text-white text-black mb-2">
                {{ item.name }}
                <!-- One intensity for the whole workout is said once, by the name -->
                <NeoBadge
                  v-if="cardIntensity(item)"
                  :tone="cardIntensity(item)!"
                  class="align-[3px] ml-1"
                  data-testid="workout-intensity"
                >
                  {{ t(`exercise.intensity.${cardIntensity(item)}`) }}
                </NeoBadge>
              </div>
              <!--
                A mixed workout groups its exercises, heavy then light, in the
                order they were done, and those with no intensity last
              -->
              <div
                v-for="group in exerciseGroups(item)"
                :key="group.intensity ?? 'none'"
                :class="group.divided ? 'mt-1.5 pt-1 border-t-2 border-zinc-300 dark:border-zinc-600' : 'not-first:mt-2'"
                :data-testid="`exercise-group-${group.intensity ?? 'none'}`"
              >
                <div v-if="group.labelled" class="flex items-center gap-2 mb-0.5">
                  <NeoBadge :tone="group.intensity!">{{ t(`exercise.intensity.${group.intensity}`) }}</NeoBadge>
                  <span class="flex-1 h-0.5 bg-zinc-300 dark:bg-zinc-600" />
                </div>
              <div
                v-for="(row, rowIndex) in group.rows"
                :key="rowIndex"
                class="flex items-center gap-2 py-1 text-sm leading-5"
                data-testid="exercise-row"
              >
                <span class="flex-1 min-w-0 truncate opacity-80">{{ row.label }}</span>
                <span
                  v-if="row.top"
                  :class="['inline-flex items-center gap-0.5 font-bold', row.record ? 'text-purple-700 dark:text-purple-300' : '']"
                >
                  {{ row.top }}
                  <span
                    v-if="row.record"
                    class="material-icons text-sm! text-yellow-500"
                    :aria-label="t('log.record')"
                    data-testid="record-star"
                  >star</span>
                </span>
              </div>
              </div>
              <div
                v-if="exerciseRows(item).length === 0"
                class="text-sm opacity-80"
              >
                {{ t("workout.summary.noExercises") }}
              </div>
            </div>
          </DynamicScrollerItem>
        </template>
      </DynamicScroller>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, onMounted, onBeforeUnmount, onUnmounted, computed, nextTick, useTemplateRef } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useHead } from "@unhead/vue";
import { DynamicScroller, DynamicScrollerItem } from "vue3-virtual-scroller";
import { getAllWorkoutSummaries, getSetting, getWorkout, getWorkoutSummaries, saveWorkout } from "@/api/data";
import { getQueue } from "@/api/plans";
import { usePlanSession } from "@/composables/usePlanSession";
import { copyExercise } from "@/utils/copyExercise";
import { parseDuration } from "@/utils/sets";
import { startTime, weekdayDate } from "@/utils/dateFormat";
import { INTENSITIES } from "@/utils/exerciseHistory";
import NeoBadge from "@/components/NeoBadge.vue";
import { useFormatLocale } from "@/composables/useFormatLocale";
import { useToast } from "@/composables/useToast";
import { useUnits } from "@/composables/useUnits";
import NeoButton from "@/components/NeoButton.vue";
import NeoHeader from "@/components/NeoHeader.vue";
import NeoPanel from "@/components/NeoPanel.vue";
import TrainingCard from "@/components/TrainingCard.vue";
import {
  buildTrainingGraph,
  graphStart,
  weekStartDay,
  type WeekStart,
  type TrainingGraph,
} from "@/utils/trainingGraph";
import type {
  Id,
  Intensity,
  QueueEntry,
  Workout,
  WorkoutSet,
  WorkoutSummary,
} from "@/types/domain";
import { nextFrame, saveLogAnchor, takeLogRestore, tallEnoughFor, type LogAnchor } from "@/utils/scrollRestore";
import DumbbellLoader from "@/components/DumbbellLoader.vue";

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

interface GraphItem {
  id: "graph";
  type: "graph";
}

/** Rows of the virtual scroller: the graph, a month header or a workout */
type LogItem = GraphItem | HeaderItem | WorkoutItem;

/** One exercise of a workout card */
interface ExerciseRow {
  label: string;
  intensity: Intensity | null;
  top: string;
  record: boolean;
}

const router = useRouter();
const { t, d } = useI18n();
const { formatLocale } = useFormatLocale();
/** Today, so a card gives the year only for other years */
const now = ref(new Date());
const { showError } = useToast();
const { start, starting } = usePlanSession();
const { distanceUnit, weightUnit } = useUnits();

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
const collapsedMonths = ref(new Set<string>());
const graph = shallowRef<TrainingGraph | null>(null);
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
  const items: LogItem[] = graph.value ? [{ id: "graph", type: "graph" }] : [];

  groupedWorkouts.value.forEach((group) => {
    // Add month header
    items.push({
      id: `header-${group.monthYear}`,
      type: "header",
      monthYear: group.monthYear,
      count: group.workouts.length,
    });

    // Add workouts, unless the month is folded
    if (collapsedMonths.value.has(group.monthYear)) return;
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
    now.value = new Date();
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
// The page being loaded, so a second call waits for it instead of returning
let pageLoading: Promise<void> | null = null;

function loadMore(): Promise<void> {
  if (pageLoading) return pageLoading;
  if (!nextCursor || loading.value) return Promise.resolve();
  const page = loadNextPage().finally(() => {
    pageLoading = null;
  });
  pageLoading = page;
  // A list that still ends on screen loads on
  void page.then(async () => {
    await nextTick();
    onListScroll();
  });
  return page;
}

async function loadNextPage() {
  try {
    loadingMore.value = true;
    await loadPage();
  } catch (error) {
    console.error(t("workout.loadError"), error);
  } finally {
    loadingMore.value = false;
  }
}

// The list scrolls with the page, so a tap on the iOS status bar brings it
// back to the top. DynamicScroller hands every listener given to it on as a
// broken onOn* handler, so the window's scrolling is listened to instead of
// the scroller's @update.
const scroller = useTemplateRef<{ $el: HTMLElement }>("scroller");
/** About five rows from the end */
const NEAR_END_PX = 5 * 70;

function onListScroll() {
  if (!scroller.value?.$el) return;
  const page = document.documentElement;
  if (window.scrollY + window.innerHeight >= page.scrollHeight - NEAR_END_PX) void loadMore();
}

window.addEventListener("scroll", onListScroll, { passive: true });
onUnmounted(() => window.removeEventListener("scroll", onListScroll));

/**
 * Fold a month's workouts away, or open them again
 */
function toggleMonth(monthYear: string) {
  const next = new Set(collapsedMonths.value);
  if (!next.delete(monthYear)) next.add(monthYear);
  collapsedMonths.value = next;
}

function isMonthCollapsed(monthYear: string): boolean {
  return collapsedMonths.value.has(monthYear);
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
function openPlan() {
  router.push({ name: "plan" });
}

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
 * The rows of a workout card: working sets and name, and the top set
 */
function exerciseRows(workout: WorkoutSummary): ExerciseRow[] {
  return workout.exercises
    // Exercises with no working set logged are left out
    .filter((exercise) => exercise.sets > 0)
    .map((exercise) => ({
      label: `${exercise.sets} × ${exercise.name}`,
      intensity: exercise.intensity,
      top: topSet(exercise),
      record: exercise.topSets.some((top) => top.record),
    }));
}

/**
 * The best set of an exercise in brief: the heaviest weight and its reps,
 * the longest hold, or for cardio the time and distance covered
 */
function topSet(exercise: WorkoutSummary["exercises"][number]): string {
  if (exercise.type === "cardio") {
    if (exercise.totalSeconds <= 0 && exercise.totalDistance <= 0) return "";
    return [
      ...(exercise.totalSeconds > 0 ? [formatSeconds(exercise.totalSeconds)] : []),
      ...(exercise.totalDistance > 0 ? [`${Math.round(exercise.totalDistance * 100) / 100} ${distanceUnit.value}`] : []),
    ].join(", ");
  }
  const tops = exercise.topSets;
  if (tops.length === 0) return "";
  if (exercise.displayType === "time") {
    const longest = tops.reduce((a, b) => (seconds(b.time) > seconds(a.time) ? b : a));
    const weight = longest.weight ? ` @ ${longest.weight} ${weightUnit.value}` : "";
    return longest.time ? `${longest.time}${weight}` : "";
  }
  const best = tops.reduce((a, b) =>
    (b.weight ?? 0) > (a.weight ?? 0) || ((b.weight ?? 0) === (a.weight ?? 0) && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a,
  );
  if (best.weight && best.reps) return `${best.weight} ${weightUnit.value} × ${best.reps}`;
  if (best.reps) return `${best.reps} ${t("exercise.reps")}`;
  return best.weight ? `${best.weight} ${weightUnit.value}` : "";
}

/** Seconds in an m:ss time, 0 when it is not one */
function seconds(time: string): number {
  return parseDuration(time) ?? 0;
}

/**
 * Load the last 4 months for the graph, in weeks that start on the user's
 * first day of the week
 */
async function loadGraph() {
  const today = new Date();
  try {
    const weekStart = weekStartDay(await getSetting<WeekStart>("weekStart", "monday").catch(() => "monday"));
    const from = graphStart(today, weekStart);
    const recent = await getAllWorkoutSummaries({ from, records: false });
    graph.value = buildTrainingGraph(recent, today, { weekStart });
  } catch (error) {
    console.error("Error loading the training graph:", error);
  }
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

onMounted(async () => {
  await Promise.all([loadWorkouts(), loadNextPlanned(), loadGraph()]);
  await returnToPlace();
});

/** The bottom of the app header, which sticks to the top, where the visible rows start */
function headerBottom(): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-height")) || 0;
}

/** The element of a row on screen. Rows the scroller set aside sit far above. */
function rowElement(key: string): HTMLElement | null {
  const rows = scroller.value?.$el.querySelectorAll<HTMLElement>("[data-anchor]") ?? [];
  return [...rows].find((row) => row.dataset.anchor === key && row.getBoundingClientRect().top > -5000) ?? null;
}

/** The first row visible below the header, and how far below it it starts */
function currentAnchor(): LogAnchor | null {
  const top = headerBottom();
  let best: LogAnchor | null = null;
  let bestTop = Infinity;
  for (const row of scroller.value?.$el.querySelectorAll<HTMLElement>("[data-anchor]") ?? []) {
    const rect = row.getBoundingClientRect();
    if (rect.bottom <= top || rect.top > window.innerHeight || rect.top >= bestTop || rect.top < -5000) continue;
    bestTop = rect.top;
    best = { key: row.dataset.anchor!, offset: rect.top - top };
  }
  return best;
}

// Leaving keeps the row the Log was showing, for Back to return to
onBeforeUnmount(() => saveLogAnchor(currentAnchor()));

/**
 * Back to the Log returns to the row it was showing. Pages are loaded until
 * that row is in the list, then the page is scrolled to it and corrected
 * frame by frame as the rows around it are measured, until it sits as far
 * below the header as it did. Without a row it falls back to the offset.
 */
async function returnToPlace() {
  const place = takeLogRestore();
  if (!place) return;
  await nextTick();
  const indexOf = (key: string) => flattenedItems.value.findIndex((item) => item.id === key);
  const anchor = place.anchor;
  while (anchor && indexOf(anchor.key) < 0 && nextCursor) {
    const before = nextCursor;
    await loadMore();
    await nextTick();
    // A page that failed to load ends it where it is
    if (nextCursor === before) break;
  }
  const index = anchor ? indexOf(anchor.key) : -1;
  if (!anchor || index < 0) {
    while (!tallEnoughFor(place.top) && nextCursor) {
      const before = nextCursor;
      await loadMore();
      await nextTick();
      if (nextCursor === before) break;
    }
    window.scrollTo(0, place.top);
    return;
  }

  // First to where the scroller thinks the row is, then onto the row itself
  window.scrollTo(0, estimatedTop(index) - headerBottom() - anchor.offset);
  let settled = 0;
  for (let frame = 0; frame < 30 && settled < 2; frame++) {
    await nextFrame();
    const row = rowElement(anchor.key);
    if (!row) {
      window.scrollTo(0, estimatedTop(index) - headerBottom() - anchor.offset);
      continue;
    }
    const off = row.getBoundingClientRect().top - headerBottom() - anchor.offset;
    if (Math.abs(off) < 1) settled++;
    else {
      settled = 0;
      window.scrollTo(0, window.scrollY + off);
    }
  }
}

/** Where a row starts in the document, from the sizes the scroller has so far */
function estimatedTop(index: number): number {
  const list = scroller.value?.$el;
  const listTop = list ? list.getBoundingClientRect().top + window.scrollY : 0;
  const sizes = (scroller.value as { $refs?: { scroller?: { sizes?: { accumulator: number }[] } } } | null)?.$refs?.scroller
    ?.sizes;
  const above = index > 0 ? (sizes?.[index - 1]?.accumulator ?? index * 70) : 0;
  return listTop + above;
}

/** The one intensity a workout's exercises have, those with none aside */
function cardIntensity(workout: WorkoutSummary): Intensity | null {
  const found = new Set(exerciseRows(workout).flatMap((row) => (row.intensity ? [row.intensity] : [])));
  return found.size === 1 ? [...found][0]! : null;
}

interface ExerciseGroup {
  intensity: Intensity | null;
  rows: ExerciseRow[];
  /** Headed by its intensity, in a mixed workout */
  labelled: boolean;
  /** The exercises with no intensity, set apart from the groups above */
  divided: boolean;
}

/**
 * A card's exercises: heavy, light and those with no intensity, each in the
 * order they were done. The groups are headed only when there are both
 * heavy and light ones, a single intensity is said by the workout's name.
 * Those with no intensity come last, set apart when there are others.
 */
function exerciseGroups(workout: WorkoutSummary): ExerciseGroup[] {
  const rows = exerciseRows(workout);
  const mixed = rows.some((row) => row.intensity) && !cardIntensity(workout);
  const groups = ([...INTENSITIES, null] as const)
    .map((intensity) => ({ intensity, rows: rows.filter((row) => row.intensity === intensity) }))
    .filter((group) => group.rows.length > 0);
  return groups.map((group, i) => ({
    ...group,
    labelled: mixed && group.intensity !== null,
    divided: i > 0 && group.intensity === null,
  }));
}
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
