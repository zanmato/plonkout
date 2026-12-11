<template>
  <BottomSheet
    :title="perArm ? t('warmup.titleArms') : t('warmup.title', { weight: ramps[0]!.workingWeight, unit: weightUnit })"
    @close="emit('close')"
  >
    <div class="flex flex-col gap-4 text-black dark:text-white" data-testid="warmup-sheet">
      <p class="text-sm opacity-80">{{ t("warmup.hint") }}</p>

      <div class="flex items-center gap-3">
        <span class="text-sm font-bold">{{ t("warmup.steps") }}</span>
        <div class="flex gap-2">
          <button
            v-for="n in WARMUP_STEP_COUNTS"
            :key="n"
            type="button"
            :class="[
              'w-10 h-10 border-2 border-nb-border rounded-md font-bold shadow-brutal-sm text-black',
              n === count ? 'bg-purple-400' : 'bg-nb-overlay',
            ]"
            :data-testid="`warmup-count-${n}`"
            @click="count = n"
          >
            {{ n }}
          </button>
        </div>
      </div>

      <!-- One ramp, or one per arm on a single arm exercise, each to its own weight -->
      <section v-for="group in groups" :key="group.arm" class="flex flex-col gap-2" :data-arm="group.arm" data-testid="warmup-group">
        <h3 v-if="perArm" class="text-sm font-bold">
          {{ t("warmup.armTo", { arm: t(`exercise.arms.${group.arm}`), weight: group.workingWeight, unit: weightUnit }) }}
        </h3>
        <ul class="flex flex-col gap-2">
          <li
            v-for="item in group.items"
            :key="`${count}-${item.index}`"
            class="flex items-center gap-3 p-2 border-2 border-nb-border rounded-lg bg-white dark:bg-zinc-800"
            data-testid="warmup-step"
          >
            <span class="w-9 h-9 shrink-0 border-2 border-nb-border rounded-full flex items-center justify-center text-sm font-bold bg-orange-500 text-white">{{ armLetter(group.arm) }}</span>
            <span class="w-12 text-sm font-semibold opacity-70">{{ Math.round(item.step.share * 100) }}%</span>
            <span class="flex-1 min-w-0">
              <span class="block font-bold">{{ item.step.weight }} {{ weightUnit }} × {{ item.step.reps }}</span>
              <span v-if="group.arm === 'both'" class="block text-xs opacity-70">{{ t("warmup.bothArms") }}</span>
            </span>
            <button
              type="button"
              :class="[
                'w-10 h-10 shrink-0 border-2 border-nb-border rounded-full flex items-center justify-center shadow-brutal-sm',
                logged[item.index] ? 'bg-orange-500 text-white' : 'bg-nb-overlay text-black',
              ]"
              :aria-label="logged[item.index] ? t('warmup.remove') : t('warmup.log')"
              :aria-pressed="logged[item.index]"
              :data-testid="`warmup-tick-${item.index}`"
              @click="emit('toggle', item.step)"
            >
              <span class="material-icons">check</span>
            </button>
          </li>
        </ul>
      </section>
    </div>
    <template #footer>
      <NeoButton variant="primary" full-width data-testid="warmup-log-all" :disabled="logged.every(Boolean)" @click="emit('logAll', steps)">
        <template #icon>
          <span class="material-icons">done_all</span>
        </template>
        {{ t("warmup.logAll") }}
      </NeoButton>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import BottomSheet from "@/components/BottomSheet.vue";
import NeoButton from "@/components/NeoButton.vue";
import { WARMUP_STEP_COUNTS, findWarmup, warmupSteps, type WarmupStep } from "@/utils/sets";
import type { WorkoutSet } from "@/types/domain";

export interface WarmupRamp {
  /** "" for a two arm lift, left or right per arm, both for both arms at once */
  arm: WorkoutSet["arm"];
  /** The first working set's weight, which the ramp leads up to */
  workingWeight: number;
}

const props = defineProps<{
  /** One ramp, or one per arm of a single arm exercise, the dominant arm first */
  ramps: WarmupRamp[];
  weightUnit: string;
  /** The smallest weight step of the exercise */
  increment: number;
  /** The exercise's sets, to show which steps are logged */
  sets: WorkoutSet[];
  /** Steps to start with, e.g. as many as were logged last time */
  initialCount: number;
}>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "toggle", step: WarmupStep): void;
  (e: "logAll", steps: WarmupStep[]): void;
}>();
const { t } = useI18n();

const count = ref(props.initialCount);
const perArm = computed(() => props.ramps.some((ramp) => ramp.arm === "left" || ramp.arm === "right"));
// The steps of every ramp in one list, which the ticks and Log all go by
const groups = computed(() => {
  let index = 0;
  return props.ramps.map((ramp) => ({
    ...ramp,
    items: warmupSteps(ramp.workingWeight, count.value, props.increment, ramp.arm || undefined).map((step) => ({
      step,
      index: index++,
    })),
  }));
});
const steps = computed(() => groups.value.flatMap((group) => group.items.map((item) => item.step)));
const logged = computed(() => steps.value.map((step) => findWarmup(props.sets, step) >= 0));

const armLetter = (arm: WorkoutSet["arm"]) => (arm === "left" ? "WL" : arm === "right" ? "WR" : "W");
</script>
