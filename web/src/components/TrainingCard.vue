<template>
  <section
    class="bg-white border-3 border-nb-border rounded-xl p-3 shadow-brutal-sm text-black dark:bg-zinc-700 dark:text-white"
    data-testid="training-card"
  >
    <!-- Two pages side by side, swiped with scroll snap -->
    <div
      ref="pager"
      class="flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain no-scrollbar"
      data-testid="training-pages"
      @scroll.passive="onScroll"
    >
      <!-- Page 1: this week -->
      <div class="w-full shrink-0 snap-start" :aria-label="t('log.thisWeek')" data-testid="page-week">
        <div class="flex items-center justify-between h-7">
          <span class="font-bold">{{ t("log.thisWeek") }}</span>
          <span
            class="inline-flex items-center gap-0.5 bg-orange-500 text-white border-2 border-nb-border rounded-full px-2 py-0.5 text-xs font-bold shadow-brutal-sm"
            :aria-label="t('log.streak', { count: graph.streak }, graph.streak)"
            data-testid="streak"
          >
            <span class="material-icons text-sm!">local_fire_department</span>{{ graph.streak }}
          </span>
        </div>
        <div class="grid grid-cols-7 gap-1.5 mt-2.5">
          <button
            v-for="day in graph.thisWeek.days"
            :key="day.key"
            type="button"
            class="flex flex-col items-center gap-1"
            :aria-label="dayAria(day)"
            :data-testid="`week-day-${day.weekday}`"
            @click="pick(day)"
          >
            <span
              :class="[
                'w-full aspect-square rounded-md flex items-center justify-center text-black',
                day.workouts.length
                  ? ['border-2 border-nb-border shadow-brutal-sm', dayClass(day)]
                  : day.planned
                    ? 'border-2 border-dashed border-purple-500'
                    : ['border border-nb-border', LEVEL[0]],
                selected?.key === day.key ? 'ring-2 ring-black dark:ring-white' : '',
              ]"
              :data-state="day.workouts.length ? 'done' : day.planned ? 'planned' : 'rest'"
            >
              <span v-if="day.workouts.length" class="material-icons text-xl!">check</span>
            </span>
            <span :class="['text-[11px]', day.today ? 'font-extrabold' : 'font-semibold opacity-70']">
              {{ t(`log.weekdayShort.${WEEKDAYS[day.weekday]}`) }}
            </span>
          </button>
        </div>
        <div
          class="grid grid-cols-12 gap-[3px] mt-3.5"
          :aria-label="t('log.pills')"
          data-testid="pills"
        >
          <span
            v-for="(share, i) in graph.pills"
            :key="i"
            :class="['h-2 rounded border border-nb-border', share >= 1 ? 'bg-orange-500' : LEVEL[0]]"
            :style="share > 0 && share < 1 ? { background: `linear-gradient(90deg, var(--color-orange-500) ${Math.round(share * 100)}%, transparent ${Math.round(share * 100)}%)` } : undefined"
            :data-share="share"
          />
        </div>
      </div>

      <!-- Page 2: the last 4 months -->
      <div class="w-full shrink-0 snap-start pl-1" :aria-label="t('log.lastMonths')" data-testid="page-months">
        <div class="flex items-center justify-between gap-2 h-7">
          <span class="font-bold truncate">{{ t("log.since", { count: graph.total, month: monthName(graph.weeks[0]!.monday) }, graph.total) }}</span>
          <div role="radiogroup" class="flex shrink-0 border-2 border-nb-border rounded-md shadow-brutal-sm overflow-hidden">
            <button
              v-for="(option, i) in MODES"
              :key="option"
              type="button"
              role="radio"
              :aria-checked="mode === option"
              :class="[
                'px-2 py-0.5 text-xs font-bold text-black',
                i ? 'border-l-2 border-nb-border' : '',
                mode === option ? 'bg-purple-300' : 'bg-nb-overlay',
              ]"
              :data-testid="`mode-${option}`"
              @click="mode = option"
            >
              {{ t(`log.mode.${option}`) }}
            </button>
          </div>
        </div>
        <div class="flex gap-1 mt-1.5">
          <div class="flex flex-col gap-[3px] pt-4 text-[10px] font-semibold opacity-70">
            <div v-for="name in WEEKDAYS" :key="name" class="h-3.5 leading-[14px] w-6">
              {{ t(`log.weekday.${name}`) }}
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex gap-[3px] h-3.5 mb-0.5 text-[10px] font-semibold opacity-70">
              <div v-for="(_, w) in graph.weeks" :key="w" class="w-3.5 shrink-0 whitespace-nowrap">
                {{ monthLabel(w) }}
              </div>
            </div>
            <div class="flex gap-[3px]">
              <div v-for="week in graph.weeks" :key="week.monday.getTime()" class="flex flex-col gap-[3px]">
                <button
                  v-for="day in week.days"
                  :key="day.key"
                  type="button"
                  :class="[
                    'w-3.5 h-3.5 rounded-[3px] p-0',
                    day.future
                      ? 'border border-dashed border-zinc-300 dark:border-zinc-600'
                      : selected?.key === day.key
                        ? 'border-2 border-black dark:border-white'
                        : 'border border-nb-border',
                    day.future ? '' : day.workouts.length ? dayClass(day) : LEVEL[0],
                  ]"
                  :aria-label="dayAria(day)"
                  :data-testid="`graph-day-${day.key}`"
                  @click="pick(day)"
                />
              </div>
            </div>
          </div>
        </div>
        <div class="flex items-center justify-end gap-1 mt-1.5 text-[11px] font-semibold" data-testid="legend">
          <template v-if="mode === 'sets'">
            <span class="opacity-70">{{ t("log.less") }}</span>
            <span v-for="level in 5" :key="level" :class="['w-2.5 h-2.5 rounded-sm border border-nb-border', LEVEL[level - 1]]" />
            <span class="opacity-70">{{ t("log.more") }}</span>
          </template>
          <template v-else>
            <span class="opacity-70">{{ t("exercise.intensity.heavy") }}</span>
            <span class="w-2.5 h-2.5 rounded-sm border border-nb-border bg-red-400" />
            <span class="opacity-70 ml-1">{{ t("exercise.intensity.light") }}</span>
            <span class="w-2.5 h-2.5 rounded-sm border border-nb-border bg-sky-300" />
          </template>
        </div>
      </div>
    </div>

    <!-- Page dots -->
    <div class="flex justify-center gap-2 mt-2.5">
      <button
        v-for="i in [0, 1]"
        :key="i"
        type="button"
        :class="[
          'h-2 rounded border border-nb-border transition-all duration-200',
          page === i ? 'w-5.5 bg-purple-500' : ['w-2', LEVEL[0]],
        ]"
        :aria-label="i ? t('log.lastMonths') : t('log.thisWeek')"
        :aria-current="page === i"
        :data-testid="`dot-${i}`"
        @click="goTo(i)"
      />
    </div>

    <!-- The day tapped, a second tap opens its workout -->
    <div
      v-if="selected"
      class="mt-2.5 pt-2.5 border-t-2 border-nb-border flex items-center justify-between gap-2"
      data-testid="day-detail"
    >
      <div class="min-w-0">
        <div class="text-xs font-semibold text-purple-700 dark:text-purple-300">{{ longDate(selected.date) }}</div>
        <div class="font-bold truncate" data-testid="day-detail-title">{{ detailTitle }}</div>
      </div>
      <span
        class="shrink-0 bg-purple-300 text-black border-2 border-nb-border rounded-md px-2 py-0.5 text-xs font-semibold shadow-brutal-sm"
        data-testid="day-detail-body"
      >
        {{ detailBody }}
      </span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { setsLevel, type GraphDay, type TrainingGraph } from "@/utils/trainingGraph";

const props = defineProps<{
  graph: TrainingGraph;
  /** The label of the plan's next session, for a planned day */
  nextPlanned?: string | null;
}>();
const emit = defineEmits<{ (e: "open", workoutId: string): void }>();
const { t, locale } = useI18n();

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const MODES = ["sets", "intensity"] as const;
/** Purple steps by sets, the first is no training */
const LEVEL = [
  "bg-zinc-200 dark:bg-zinc-800",
  "bg-purple-200 dark:bg-purple-900",
  "bg-purple-300 dark:bg-purple-700",
  "bg-purple-500",
  "bg-purple-700 dark:bg-purple-300",
];

const page = ref(0);
const mode = ref<(typeof MODES)[number]>("sets");
const pager = ref<HTMLElement | null>(null);

function dayClass(day: GraphDay): string {
  if (mode.value === "intensity") {
    if (day.intensity === "heavy") return "bg-red-400";
    if (day.intensity === "light") return "bg-sky-300";
    return "bg-purple-300";
  }
  return LEVEL[setsLevel(day.sets, day.workouts.length > 0)]!;
}

// The latest day trained is shown until another is tapped
const latestTrained = computed(() =>
  [...props.graph.weeks].reverse().flatMap((week) => [...week.days].reverse()).find((day) => day.workouts.length > 0),
);
const selectedKey = ref<string | null>(null);
watch(
  () => props.graph,
  () => {
    selectedKey.value = null;
  },
);
const selected = computed<GraphDay | undefined>(() => {
  const key = selectedKey.value;
  if (!key) return latestTrained.value ?? props.graph.thisWeek.days.find((day) => day.today);
  return props.graph.weeks.flatMap((week) => week.days).find((day) => day.key === key);
});

function pick(day: GraphDay) {
  if (selected.value?.key === day.key && day.workouts.length > 0) {
    emit("open", day.workouts[0]!.id);
    return;
  }
  selectedKey.value = day.key;
}

const intensityWord = (day: GraphDay) => (day.intensity ? ` · ${t(`log.intensityWord.${day.intensity}`)}` : "");

const detailTitle = computed(() => {
  const day = selected.value;
  if (!day) return "";
  if (day.workouts.length) return day.workouts.map((workout) => workout.name || t("workout.unnamed")).join(" + ");
  if (day.planned) return props.nextPlanned || t("log.planned");
  return t("log.restDay");
});

const detailBody = computed(() => {
  const day = selected.value;
  if (!day) return "";
  if (day.workouts.length) return `${t("log.sets", { count: day.sets }, day.sets)}${intensityWord(day)}`;
  if (day.planned) return t("log.plannedNotLogged");
  return t("log.nothingLogged");
});

function dayAria(day: GraphDay): string {
  const state = day.workouts.length
    ? t("log.aria.done", { count: day.sets }, day.sets)
    : day.planned
      ? t("log.aria.planned")
      : day.future
        ? ""
        : t("log.aria.rest");
  return [longDate(day.date), state, day.today ? t("common.today") : ""].filter(Boolean).join(", ");
}

const longDate = (date: Date) =>
  new Intl.DateTimeFormat(locale.value, { weekday: "short", month: "short", day: "numeric" }).format(date);
const monthName = (date: Date) => new Intl.DateTimeFormat(locale.value, { month: "short" }).format(date);

/** A month's name over the first week that starts in it */
function monthLabel(index: number): string {
  const monday = props.graph.weeks[index]!.monday;
  const previous = props.graph.weeks[index - 1]?.monday;
  return !previous || previous.getMonth() !== monday.getMonth() ? monthName(monday) : "";
}

function onScroll() {
  const el = pager.value;
  if (!el || !el.clientWidth) return;
  page.value = Math.round(el.scrollLeft / el.clientWidth);
}

function goTo(index: number) {
  page.value = index;
  const el = pager.value;
  if (el && typeof el.scrollTo === "function") el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
}
</script>

<style scoped>
.no-scrollbar {
  scrollbar-width: none;
}
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
</style>
