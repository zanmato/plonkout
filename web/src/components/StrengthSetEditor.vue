<template>
  <div
    ref="root"
    class="bg-nb-overlay border-2 border-nb-border rounded-lg p-4 shadow-brutal-sm dark:bg-zinc-800"
    :data-exercise-index="exerciseIndex"
    :data-set-index="setIndex"
    @input="onTyped"
    @click="touched = true"
    @focusout="flushCelebration"
  >
    <!-- What the plan asks of this set, and doing it as planned -->
    <div
      v-if="target"
      class="flex items-center justify-between gap-2 mb-2"
      :data-testid="target ? 'set-target' : undefined"
    >
      <div
        class="text-xs font-semibold text-purple-700 dark:text-purple-300 min-w-0"
      >
        {{ targetLabel }}
      </div>
      <button
        v-if="trackDone"
        type="button"
        :class="[
          'shrink-0 inline-flex items-center gap-1 border-2 border-nb-border rounded-md px-2 py-0.5 text-xs font-bold shadow-brutal-sm transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none hover:shadow-none hover:translate-x-0.5 hover:translate-y-0.5 active:shadow-none active:translate-x-0.5 active:translate-y-0.5',
          set.done ? 'bg-green-500 text-white' : 'bg-purple-300 text-black',
        ]"
        :aria-label="set.done ? t('set.markNotDone') : t('set.fillAsPlanned')"
        :aria-pressed="Boolean(set.done)"
        :data-testid="set.done ? 'set-done' : 'as-planned'"
        @click="tickOff"
      >
        <span class="material-icons text-sm!">check</span>
        {{ set.done ? t("set.done") : t("plan.asPlanned") }}
      </button>
    </div>

    <div class="flex items-center justify-between mb-3">
      <!-- Set Number: a tap flips warm up, holding it picks any set type -->
      <button
        type="button"
        :class="[
          'w-9 h-9 min-w-9 min-h-9 flex-shrink-0 border-2 border-nb-border rounded-full flex items-center justify-center text-sm font-bold shadow-brutal-sm select-none touch-manipulation',
          SET_TYPE_CLASS[set.type] ?? SET_TYPE_CLASS.regular,
        ]"
        :aria-label="t('setType.badge', { set: setNumber })"
        aria-haspopup="dialog"
        data-testid="set-badge"
        @keydown="badgeKey"
        @pointerdown="pressStart"
        @pointerup="pressEnd"
        @pointerleave="pressCancel"
        @pointercancel="pressCancel"
        @contextmenu.prevent
        @click="badgeClick"
      >
        {{ setNumber }}
      </button>

      <!-- Weight, Reps/Time, RPE, and Arm -->
      <div class="flex gap-4">
        <!-- Weight -->
        <div class="flex flex-col items-center text-center">
          <div class="relative flex items-center">
            <input
              ref="primaryInput"
              :value="set.weight"
              type="number"
              inputmode="decimal"
              step="0.5"
              tabindex="0"
              class="text-base font-bold text-black bg-transparent border-none text-center w-16 focus:outline-none dark:text-white"
              :placeholder="weightPlaceholder"
              @input="
                $emit(
                  'update:weight',
                  ($event.target as HTMLInputElement).value ? Number(($event.target as HTMLInputElement).value) : null,
                )
              "
            />
          </div>
          <div
            class="text-xs font-medium text-black opacity-70 dark:text-white"
          >
            {{ weightUnit }}
          </div>
        </div>

        <!-- Reps or Time -->
        <div class="flex flex-col items-center text-center">
          <div class="relative flex items-center">
            <input
              v-if="exercise.displayType === 'reps'"
              :value="set.reps"
              type="number"
              inputmode="decimal"
              tabindex="0"
              class="text-base font-bold text-black bg-transparent border-none text-center w-16 focus:outline-none dark:text-white"
              :placeholder="repsPlaceholder"
              @input="
                $emit(
                  'update:reps',
                  ($event.target as HTMLInputElement).value ? Number(($event.target as HTMLInputElement).value) : null,
                )
              "
            />
            <template v-else>
              <!-- Hold stopwatch, typing a time still works -->
              <button
                v-if="trackDone"
                type="button"
                :class="[
                  'w-7 h-7 shrink-0 border-2 border-nb-border rounded-full flex items-center justify-center',
                  holdStartedAt !== null ? 'bg-purple-500 text-white' : 'bg-nb-overlay text-black',
                ]"
                :aria-label="holdStartedAt !== null ? t('hold.stop') : t('hold.start')"
                data-testid="hold-toggle"
                @click="toggleHold"
              >
                <span class="material-icons text-base!">{{ holdStartedAt !== null ? "stop" : "play_arrow" }}</span>
              </button>
              <span
                v-if="holdStartedAt !== null"
                class="text-base font-bold text-black text-center w-16 tabular-nums dark:text-white"
                data-testid="hold-elapsed"
              >{{ formatDuration(holdElapsed) }}</span>
              <input
                v-else
                :value="set.time"
                type="text"
                tabindex="0"
                class="text-base font-bold text-black bg-transparent border-none text-center w-16 focus:outline-none dark:text-white"
                :placeholder="target?.time || '0:00'"
                @input="$emit('update:time', ($event.target as HTMLInputElement).value)"
              />
            </template>
          </div>
          <div
            v-if="holdStartedAt !== null && holdTarget"
            class="relative w-full h-1.5 mt-1 rounded-full border border-nb-border bg-nb-overlay overflow-hidden dark:bg-zinc-700"
            data-testid="hold-progress"
          >
            <div
              :class="['absolute inset-y-0 left-0', holdElapsed >= holdTarget ? 'bg-green-500' : 'bg-purple-500']"
              :style="{ width: `${Math.min(100, (holdElapsed / holdTarget) * 100)}%` }"
            />
          </div>
          <div
            class="text-xs font-medium text-black lowercase dark:text-white relative"
          >
            <template v-if="exercise.displayType === 'reps'">
              <div class="flex items-center gap-1">
                <span class="opacity-70">{{ t("exercise.reps") }}</span>
                <button
                  v-if="set.weight && (previousReps || highestReps)"
                  class="text-purple-600 hover:text-purple-800 dark:text-purple-400 dark:hover:text-purple-300 ml-1 p-0.5 rounded hover:bg-purple-100 dark:hover:bg-purple-900/20"
                  :title="t('exercise.repHistory')"
                  @click="repHistoryPanel!.toggle($event)"
                >
                  <span class="m-icon text-sm">history</span>
                </button>
              </div>
              <span
                v-if="isRepRecord"
                class="absolute top-[1px] -right-6 text-yellow-500 text-sm m-icon animate-pulse"
                :title="t('exercise.newRepRecord')"
              >
                star
              </span>
            </template>
            <template v-else>
              {{ t("exercise.time") }}
            </template>
          </div>

          <!-- Rep History Popover -->
          <Popover
            ref="repHistoryPanel"
            :showCloseIcon="true"
            class="rep-history-popover"
          >
            <div class="p-3 min-w-40">
              <h4 class="font-semibold mb-2 text-sm">
                {{ t("exercise.repHistory") }}
              </h4>
              <div class="space-y-1 text-xs">
                <div
                  v-if="previousReps"
                  class="flex justify-between items-center"
                >
                  <span>{{ t("exercise.previousBestFull") }}:</span>
                  <span
                    class="font-medium text-purple-600 dark:text-purple-400"
                    >{{ previousReps }}</span>
                </div>
                <div
                  v-if="highestReps"
                  class="flex justify-between items-center"
                >
                  <span>{{ t("exercise.highestReps") }}:</span>
                  <span
                    class="font-medium text-purple-600 dark:text-purple-400"
                    >{{ highestReps }}</span>
                </div>
              </div>
            </div>
          </Popover>
        </div>

        <!-- RPE -->
        <div class="flex flex-col items-center text-center">
          <input
            :value="set.rpe"
            type="number"
            inputmode="numeric"
            min="1"
            max="10"
            tabindex="0"
            class="text-base font-bold text-black bg-transparent border-none text-center w-16 focus:outline-none dark:text-white"
            :placeholder="set.type === 'failure' ? '10' : '0'"
            @input="
              $emit(
                'update:rpe',
                ($event.target as HTMLInputElement).value ? Number(($event.target as HTMLInputElement).value) : null,
              )
            "
          />
          <div
            class="text-xs font-medium text-black opacity-70 dark:text-white"
          >
            RPE
          </div>
        </div>

        <!-- Arm (only for single arm exercises) -->
        <div
          v-if="exercise.singleArm"
          class="flex flex-col items-center text-center"
        >
          <select
            :value="set.arm"
            tabindex="0"
            class="text-base font-bold text-black bg-transparent text-align-last-center border-none text-center w-16 focus:outline-none appearance-none dark:text-white"
            @change="$emit('update:arm', ($event.target as HTMLSelectElement).value as Arm)"
            @blur="handleSelectBlur"
          >
            <option value="">-</option>
            <option value="left">
              {{ t("exercise.arms.left") }}
            </option>
            <option value="right">
              {{ t("exercise.arms.right") }}
            </option>
          </select>
          <div
            class="text-xs font-medium text-black opacity-70 lowercase dark:text-white"
          >
            {{ t("exercise.arm") }}
          </div>
        </div>
      </div>
    </div>

    <!--
      Under the planned weight but close: the gym may not have that weight,
      e.g. 36.25 on a stack for a planned 37.5. Marked, it meets the target.
    -->
    <button
      v-if="nearestOffered"
      type="button"
      :class="[
        'mb-3 inline-flex items-center gap-1 border-2 border-nb-border rounded-full px-2 py-0.5 text-xs font-bold text-black shadow-brutal-sm transition-all duration-200 active:shadow-none active:translate-x-0.5 active:translate-y-0.5',
        set.nearest ? 'bg-purple-300' : 'bg-white dark:bg-zinc-600 dark:text-white',
      ]"
      :aria-pressed="Boolean(set.nearest)"
      data-testid="set-nearest"
      @click="$emit('update:nearest', !set.nearest)"
    >
      <span class="material-icons text-sm!">{{ set.nearest ? "check" : "straighten" }}</span>
      {{ t("set.nearest", { weight: targetWeight, unit: weightUnit }) }}
    </button>

    <!-- Notes and % of max Row -->
    <div class="flex items-center">
      <!-- % of max -->
      <div class="flex flex-col items-center text-center mr-3">
        <div class="text-base font-bold text-black dark:text-white">
          {{ maxPercentage }}
        </div>
        <div class="text-xs font-medium text-black opacity-70 dark:text-white">
          {{ t("exercise.percentOfMax") }}
        </div>
      </div>

      <!-- Notes -->
      <div class="flex flex-col flex-1">
        <input
          :value="set.notes"
          type="text"
          tabindex="0"
          class="bg-white border-2 border-nb-border rounded-md px-2 py-1 text-sm font-medium text-black focus:outline-none dark:bg-black dark:text-white"
          :placeholder="t('exercise.notes')"
          @input="$emit('update:notes', ($event.target as HTMLInputElement).value)"
        />
      </div>

      <!-- Add Set Tab Field (minimal but tabbable) - only show on last set -->
      <div class="flex flex-col">
        <input
          ref="addSetInput"
          type="text"
          :tabindex="isLastSet ? 0 : -1"
          class="w-4 h-1 text-transparent bg-transparent border-none focus:bg-purple-100 focus:border-2 focus:border-purple-300 focus:rounded-md focus:px-2 focus:py-1 focus:text-sm focus:font-medium focus:text-purple-600 focus:outline-none focus:w-auto focus:h-auto focus:text-purple-600 dark:focus:bg-purple-900/20 dark:focus:border-purple-600 dark:focus:text-purple-400"
          :placeholder="t('workout.addSet')"
          @focus="handleAddSetFocus"
          @input="handleAddSetInput"
        />
      </div>

      <!-- Delete Set Button (only show if more than one set) -->
      <div v-if="exercise.sets.length > 1" class="flex flex-col">
        <DestructiveButton
          :confirm-text="t('workout.deleteSet')"
          size="sm"
          class="w-8 h-8 !px-0 !py-0 rounded-full"
          icon-only
          @confirm="$emit('delete-set')"
        >
          <template #icon>
            <span class="material-icons">delete</span>
          </template>
        </DestructiveButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import Popover from "@/volt/Popover.vue";
import DestructiveButton from "@/components/DestructiveButton.vue";
import { formatSetTarget } from "@/utils/plan";
import { SET_TYPE_CLASS, formatDuration, parseDuration } from "@/utils/sets";
import { celebrate } from "@/utils/celebrate";
import type { Arm, Target, WorkoutExercise, WorkoutSet } from "@/types/domain";

const { t } = useI18n();

const repHistoryPanel = ref<InstanceType<typeof Popover> | null>(null);
const addSetInput = ref<HTMLInputElement | null>(null);
const primaryInput = ref<HTMLInputElement | null>(null);

defineExpose({
  /** Focus the first input of this set */
  focus: () => primaryInput.value?.focus(),
});

const props = withDefaults(
  defineProps<{
    set: WorkoutSet;
    exercise: WorkoutExercise;
    exerciseIndex: number;
    setIndex: number;
    setNumber: string;
    weightUnit: string;
    isWeightRecord?: boolean;
    isRepRecord?: boolean;
    previousReps?: number | null;
    highestReps?: number | null;
    maxPercentage: string;
    /** The plan's target this set was prefilled for */
    target?: Target | null;
    /** The target's weight for this set's arm */
    targetWeight?: number | null;
    /** Sets are ticked off as done, in a workout but not in a template */
    trackDone?: boolean;
  }>(),
  {
    isWeightRecord: false,
    isRepRecord: false,
    previousReps: null,
    highestReps: null,
    target: null,
    targetWeight: null,
    trackDone: false,
  },
);

/**
 * Offer "nearest weight" on a set under its planned weight, but not so far
 * under that it is another weight altogether. Must match weightMet in
 * server/internal/plan/compare.go.
 */
const nearestOffered = computed(() => {
  const planned = props.targetWeight;
  const weight = props.set.weight;
  if (!props.trackDone || planned === null || weight === null || weight <= 0) return false;
  return weight + 0.5 < planned && weight >= planned * 0.9;
});

const targetLabel = computed(() =>
  props.target
    ? formatSetTarget(props.target, {
        unit: props.weightUnit,
        to: t("plan.to"),
        weight: props.targetWeight,
      })
    : "",
);

// The target shows through an empty input as a hint of what to lift
const weightPlaceholder = computed(() =>
  props.targetWeight !== null ? String(props.targetWeight) : "0",
);
const repsPlaceholder = computed(() =>
  props.target?.reps != null ? String(props.target.reps) : "0",
);

const isEmpty = (value: unknown) =>
  value === null || value === undefined || value === "";

// Check if this is the last set in the exercise (only last set shows add-set field)
const isLastSet = computed(() => {
  return props.setIndex === props.exercise.sets.length - 1;
});

const emit = defineEmits<{
  toggleSetType: [];
  pickSetType: [];
  toggleDone: [];
  "update:weight": [value: number | null];
  "update:reps": [value: number | null];
  "update:time": [value: string];
  "update:rpe": [value: number | null];
  "update:arm": [value: Arm];
  "update:notes": [value: string];
  "update:nearest": [value: boolean];
  "add-set": [];
  "delete-set": [];
}>();

// Confetti when the user makes this set a record, by the star's own rules,
// once the set has both weight and reps (a time for a hold) and the typing
// has settled: on leaving the set or a moment after the last change. As
// planned and stopping a hold burst at once. Not for a record the workout was
// opened with, nor again while typing keeps it one, but again once it
// stopped being one and became one again. Never in a template.
const SETTLE_MS = 600;
const root = useTemplateRef<HTMLElement>("root");
const touched = ref(false);
const filledIn = computed(() =>
  props.exercise.displayType === "time"
    ? Boolean(props.set.time)
    : !isEmpty(props.set.weight) && Number(props.set.reps) > 0,
);
const celebrates = computed(
  () => props.trackDone && filledIn.value && (props.isWeightRecord || props.isRepRecord),
);
let celebrated = false;
let atOnce = false;
let settle: ReturnType<typeof setTimeout> | null = null;

function cancelCelebration() {
  if (settle) clearTimeout(settle);
  settle = null;
}

function fireCelebration() {
  cancelCelebration();
  atOnce = false;
  if (celebrated || !celebrates.value || !root.value) return;
  celebrated = true;
  void celebrate(root.value).catch(() => {});
}

/** Bursts now if the typing just made a record, instead of after the pause */
function flushCelebration() {
  if (settle) fireCelebration();
}

function onTyped() {
  touched.value = true;
  // Each change waits for the next pause
  if (settle) {
    cancelCelebration();
    settle = setTimeout(fireCelebration, SETTLE_MS);
  }
}

watch(celebrates, (now) => {
  if (!now) {
    cancelCelebration();
    celebrated = false;
    return;
  }
  if (celebrated || !touched.value) return;
  if (atOnce) fireCelebration();
  else {
    cancelCelebration();
    settle = setTimeout(fireCelebration, SETTLE_MS);
  }
});

/** As planned and the hold stopwatch burst at once */
function celebrateAtOnce() {
  touched.value = true;
  atOnce = true;
  flushCelebration();
  // Not left armed for a later edit if this one made no record
  setTimeout(() => {
    atOnce = false;
  }, 0);
}

/**
 * Do the set as planned, or undo that: filled in from the target where
 * nothing was logged yet and ticked off, so a set done as planned is one tap.
 */
function tickOff() {
  celebrateAtOnce();
  if (!props.set.done) fillTarget();
  emit("toggleDone");
}

function fillTarget() {
  const target = props.target;
  if (!target) return;
  if (props.targetWeight !== null && isEmpty(props.set.weight)) emit("update:weight", props.targetWeight);
  if (props.exercise.displayType === "reps") {
    if (target.reps !== null && isEmpty(props.set.reps)) emit("update:reps", target.reps);
  } else if (target.time && !props.set.time) {
    emit("update:time", target.time);
  }
}

// A long press on the badge opens the set type list, a tap flips warm up
const LONG_PRESS_MS = 400;
let pressTimer: ReturnType<typeof setTimeout> | null = null;
let longPressed = false;

function pressStart() {
  longPressed = false;
  pressCancel();
  pressTimer = setTimeout(() => {
    pressTimer = null;
    longPressed = true;
    emit("pickSetType");
  }, LONG_PRESS_MS);
}

function pressEnd() {
  pressCancel();
}

function pressCancel() {
  if (pressTimer) clearTimeout(pressTimer);
  pressTimer = null;
}

// The keyboard's way to the set type list, like a context menu
function badgeKey(event: KeyboardEvent) {
  if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
    event.preventDefault();
    emit("pickSetType");
  }
}

function badgeClick() {
  // The click that ends a long press is not a tap
  if (longPressed) {
    longPressed = false;
    return;
  }
  emit("toggleSetType");
}

// The hold stopwatch counts from when it started, so a locked screen does
// not stop it
const holdStartedAt = ref<number | null>(null);
const holdNow = ref(Date.now());
let holdTicker: ReturnType<typeof setInterval> | null = null;
const holdElapsed = computed(() =>
  holdStartedAt.value === null ? 0 : Math.floor((holdNow.value - holdStartedAt.value) / 1000),
);
const holdTarget = computed(() => parseDuration(props.target?.time));

function toggleHold() {
  if (holdStartedAt.value === null) {
    holdStartedAt.value = Date.now();
    holdNow.value = holdStartedAt.value;
    holdTicker = setInterval(() => {
      holdNow.value = Date.now();
    }, 200);
    return;
  }
  holdNow.value = Date.now();
  celebrateAtOnce();
  const elapsed = holdElapsed.value;
  stopHold();
  emit("update:time", formatDuration(elapsed));
  // Stopping the hold is the set done, which starts rest
  if (!props.set.done) emit("toggleDone");
}

function stopHold() {
  if (holdTicker) clearInterval(holdTicker);
  holdTicker = null;
  holdStartedAt.value = null;
}

onUnmounted(() => {
  stopHold();
  pressCancel();
  cancelCelebration();
});

function handleSelectBlur() {
  // Force viewport update for iOS when select loses focus
  if (window.visualViewport) {
    // Force reflow
    document.body.style.transform = "translateZ(0)";
    requestAnimationFrame(() => {
      document.body.style.transform = "";
    });
  }
}

function handleAddSetFocus() {
  // Trigger add set when field receives focus
  emit("add-set");
}

function handleAddSetInput() {
  // Trigger add set on any input and clear the field
  emit("add-set");
  if (addSetInput.value) {
    addSetInput.value.value = "";
  }
}
</script>
