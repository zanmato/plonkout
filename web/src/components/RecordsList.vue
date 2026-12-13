<template>
  <div class="space-y-4 text-black dark:text-white" data-testid="records">
    <!-- Years a record was set in -->
    <div class="flex gap-2 overflow-x-auto hide-scrollbar" role="radiogroup" :aria-label="t('records.years')">
      <button
        v-for="option in yearOptions"
        :key="option.value"
        type="button"
        role="radio"
        :aria-checked="year === option.value"
        :class="[
          'shrink-0 px-3 py-1.5 border-2 border-nb-border rounded-md text-xs font-bold shadow-brutal-sm text-black',
          year === option.value ? 'bg-purple-300' : 'bg-nb-overlay',
        ]"
        :data-testid="`year-${option.value}`"
        @click="pickYear(option.value)"
      >
        {{ option.label }}
      </button>
    </div>

    <div v-if="loading" class="flex items-center justify-center py-8">
      <DumbbellLoader :size="64" :label="t('statistics.loading')" />
    </div>

    <template v-else>
      <p class="text-sm font-semibold" data-testid="records-summary">
        <span class="font-bold text-purple-700 dark:text-purple-300">{{ t("records.count", { count }, count) }}</span>
        {{
          year === ALL
            ? t("records.standing")
            : t("records.setIn", { year, exercises: rows.length }, rows.length)
        }}
      </p>

      <NeoPanel v-if="rows.length === 0" class="text-center">
        <div class="font-bold">{{ t("records.none") }}</div>
      </NeoPanel>

      <section
        v-for="exercise in rows"
        :key="exercise.name"
        class="bg-white border-3 border-nb-border rounded-xl px-3.5 py-3 shadow-brutal dark:bg-zinc-700"
        :data-testid="`records-${exercise.name}`"
      >
        <button
          type="button"
          class="w-full flex items-center justify-between gap-2 pb-2 border-b-2 border-nb-border text-left"
          :aria-label="t('records.openStats', { exercise: exercise.name })"
          data-testid="records-open"
          @click="emit('open', exercise.name)"
        >
          <span class="text-lg font-bold truncate">{{ exercise.name }}</span>
          <span class="material-icons opacity-70">chevron_right</span>
        </button>
        <div class="grid grid-cols-[1.1fr_1fr_1fr] gap-x-2 pt-1.5 text-xs font-semibold opacity-70">
          <span></span>
          <span>{{ exercise.columns[0] }}</span>
          <span>{{ exercise.columns[1] }}</span>
        </div>
        <div
          v-for="row in exercise.rows"
          :key="row.reps"
          class="grid grid-cols-[1.1fr_1fr_1fr] gap-x-2 items-center py-1.5 border-t border-zinc-200 dark:border-zinc-600"
          data-testid="record-row"
        >
          <span class="text-sm">{{ t("records.repMax", { reps: row.reps }) }}</span>
          <span
            v-for="(cell, i) in row.cells"
            :key="i"
            :class="cell && !cell.current ? 'opacity-45' : ''"
            :data-current="cell?.current ?? false"
          >
            <template v-if="cell">
              <span class="flex items-center gap-0.5 font-bold">
                {{ cell.weight }} {{ weightUnit }}
                <span v-if="cell.current && year !== ALL" class="material-icons text-sm! text-yellow-500" :aria-label="t('log.record')">star</span>
              </span>
              <span class="block text-xs opacity-70">{{ cell.date }}</span>
            </template>
            <template v-else-if="exercise.singleArm && i < 2">–</template>
          </span>
        </div>
      </section>

      <p class="text-xs opacity-70">{{ t("records.workingSets") }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useFormatLocale } from "@/composables/useFormatLocale";
import NeoPanel from "@/components/NeoPanel.vue";
import { getRecords, getSetting } from "@/api/data";
import { useUnits } from "@/composables/useUnits";
import type { Records, RepRecord } from "@/types/domain";
import DumbbellLoader from "@/components/DumbbellLoader.vue";

const emit = defineEmits<{ (e: "open", exerciseName: string): void }>();
const { t } = useI18n();
const { formatLocale } = useFormatLocale();
const { weightUnit } = useUnits();

const ALL = "all";
const year = ref<string>(String(new Date().getFullYear()));
const records = ref<Records>({ years: [], exercises: [] });
/** Every year a standing record was set in, from the unfiltered answer */
const years = ref<number[]>([]);
const loading = ref(true);
const dominant = ref<"left" | "right">("right");

const yearOptions = computed(() => [
  { value: ALL, label: t("records.all") },
  ...years.value.map((y) => ({ value: String(y), label: String(y) })),
]);

interface Cell {
  weight: number;
  date: string;
  /** Set in the picked year, or standing when all years are shown */
  current: boolean;
}

function inYear(record: RepRecord): boolean {
  return year.value === ALL || new Date(record.date).getFullYear() === Number(year.value);
}

function formatDate(date: string): string {
  const options: Intl.DateTimeFormatOptions =
    year.value === ALL ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" };
  return new Intl.DateTimeFormat(formatLocale.value, options).format(new Date(date));
}

const toCell = (record: RepRecord | undefined): Cell | null =>
  record ? { weight: record.weight, date: formatDate(record.date), current: inYear(record) } : null;

const rows = computed(() =>
  records.value.exercises
    .map((exercise) => {
      // The dominant arm comes first, like the plan lists its weights
      const arms = exercise.singleArm ? [dominant.value, dominant.value === "right" ? "left" : "right"] : [""];
      const byReps = new Map<number, RepRecord[]>();
      for (const record of exercise.records) byReps.set(record.reps, [...(byReps.get(record.reps) ?? []), record]);
      return {
        name: exercise.name,
        singleArm: exercise.singleArm,
        columns: exercise.singleArm
          ? arms.map((arm) => t(`exercise.arms.${arm}`))
          : [t("exercise.arms.both"), ""],
        rows: [...byReps.entries()]
          .sort(([a], [b]) => a - b)
          .map(([reps, list]) => ({
            reps,
            cells: exercise.singleArm
              ? arms.map((arm) => toCell(list.find((r) => r.arm === arm)))
              : [toCell(list.find((r) => r.arm === "")), null],
          })),
      };
    })
    .filter((exercise) => exercise.rows.length > 0),
);

/** Records set in the picked year, or every standing one */
const count = computed(() =>
  rows.value.reduce((n, exercise) => n + exercise.rows.flatMap((row) => row.cells).filter((c) => c?.current).length, 0),
);

async function load() {
  loading.value = true;
  try {
    records.value = await getRecords(year.value === ALL ? undefined : Number(year.value));
    if (year.value === ALL) years.value = records.value.years;
  } catch (error) {
    console.error("Error loading records:", error);
  } finally {
    loading.value = false;
  }
}

async function pickYear(value: string) {
  year.value = value;
  await load();
}

onMounted(async () => {
  dominant.value = await getSetting<"left" | "right">("dominantArm", "right").catch(() => "right" as const);
  // All years first, to know which years had records
  const thisYear = year.value;
  year.value = ALL;
  await load();
  if (years.value.includes(Number(thisYear))) await pickYear(thisYear);
});
</script>
