<template>
  <BottomSheet :title="t('warmup.title', { weight: workingWeight, unit: weightUnit })" @close="emit('close')">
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

      <ul class="flex flex-col gap-2">
        <li
          v-for="(step, i) in steps"
          :key="`${count}-${i}`"
          class="flex items-center gap-3 p-2 border-2 border-nb-border rounded-lg bg-white dark:bg-zinc-800"
          data-testid="warmup-step"
        >
          <span class="w-9 h-9 shrink-0 border-2 border-nb-border rounded-full flex items-center justify-center text-sm font-bold bg-orange-500 text-white">W</span>
          <span class="w-12 text-sm font-semibold opacity-70">{{ Math.round(step.share * 100) }}%</span>
          <span class="flex-1 min-w-0">
            <span class="block font-bold">{{ step.weight }} {{ weightUnit }} × {{ step.reps }}</span>
            <span v-if="bothArms" class="block text-xs opacity-70">{{ t("warmup.bothArms") }}</span>
          </span>
          <button
            type="button"
            :class="[
              'w-10 h-10 shrink-0 border-2 border-nb-border rounded-full flex items-center justify-center shadow-brutal-sm',
              logged[i] ? 'bg-orange-500 text-white' : 'bg-nb-overlay text-black',
            ]"
            :aria-label="logged[i] ? t('warmup.remove') : t('warmup.log')"
            :aria-pressed="logged[i]"
            :data-testid="`warmup-tick-${i}`"
            @click="emit('toggle', step)"
          >
            <span class="material-icons">check</span>
          </button>
        </li>
      </ul>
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

const props = defineProps<{
  /** The first working set's weight, which the ramp leads up to */
  workingWeight: number;
  weightUnit: string;
  /** The smallest weight step of the exercise */
  increment: number;
  /** The exercise's sets, to show which steps are logged */
  sets: WorkoutSet[];
  /** Steps to start with, e.g. as many as were logged last time */
  initialCount: number;
  /** A single arm exercise warms up both arms at once */
  bothArms?: boolean;
}>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "toggle", step: WarmupStep): void;
  (e: "logAll", steps: WarmupStep[]): void;
}>();
const { t } = useI18n();

const count = ref(props.initialCount);
const steps = computed(() => warmupSteps(props.workingWeight, count.value, props.increment));
const logged = computed(() => steps.value.map((step) => findWarmup(props.sets, step) >= 0));
</script>
