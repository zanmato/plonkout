<template>
  <div class="workout-edit flex-1 flex flex-col">
    <!-- Header -->
    <NeoHeader>
      <template #left>
        <NeoButton
          variant="primary"
          size="header"
          data-testid="back-button"
          @click="goBack"
        >
          <template #icon>
            <span class="material-icons">arrow_back</span>
          </template>
        </NeoButton>
      </template>

      <template #middle>
        <h1>
          {{ heading }}
        </h1>
      </template>

      <template #right>
        <!--
          The save spinner takes the more button's icon, or a box of the same
          size before the first save, so the header never changes width. It
          shows only for saves slower than a moment, see useDelayedFlag.
        -->
        <NeoButton
          v-if="!isNew"
          variant="overlay"
          size="header"
          :aria-label="showSaving ? t('workout.saving') : undefined"
          @click="showContextMenu = true"
        >
          <template #icon>
            <span
              v-if="showSaving"
              class="block w-4 h-4 border-2 border-nb-text border-t-transparent rounded-full animate-spin"
              data-testid="saving-indicator"
            ></span>
            <span v-else class="material-icons">more_vert</span>
          </template>
        </NeoButton>
        <div
          v-else
          class="w-10 h-10 shrink-0 flex items-center justify-center"
          role="status"
          :aria-label="showSaving ? t('workout.saving') : undefined"
        >
          <span
            v-if="showSaving"
            class="block w-4 h-4 border-2 border-nb-text border-t-transparent rounded-full animate-spin"
            data-testid="saving-indicator"
          ></span>
        </div>
      </template>
    </NeoHeader>

    <!-- The workout's or template's actions, from the header's more button -->
    <BottomSheet
      v-if="showContextMenu"
      :title="isTemplate ? t('workout.menuTemplate') : t('workout.menuWorkout')"
      @close="showContextMenu = false"
    >
      <div class="space-y-3" data-testid="workout-menu">
        <NeoButton
          v-if="!isTemplate"
          variant="secondary"
          full-width
          @click="saveAsTemplate"
        >
          <template #icon>
            <span class="material-icons">save_as</span>
          </template>
          {{ t("workout.saveAsTemplate") }}
        </NeoButton>
        <NeoButton
          v-if="!isTemplate"
          variant="primary"
          full-width
          @click="duplicateWorkout"
        >
          <template #icon>
            <span class="material-icons">content_copy</span>
          </template>
          {{ t("workout.duplicate") }}
        </NeoButton>
        <DestructiveButton
          :confirm-text="
            isTemplate ? t('templates.delete') : t('workout.delete')
          "
          full-width
          @confirm="deleteWorkoutConfirmed"
        >
          <template #icon>
            <span class="material-icons">delete</span>
          </template>
          {{ isTemplate ? t("templates.delete") : t("workout.delete") }}
        </DestructiveButton>
      </div>
    </BottomSheet>

    <!-- Content -->
    <div class="flex-1">
      <div class="p-4 space-y-6">
        <!-- Workout Details -->
        <NeoPanel class="space-y-6">
          <!-- The planned session this workout was started from -->
          <button
            v-if="plannedSession"
            type="button"
            class="inline-flex items-center gap-1 bg-purple-300 text-black border-2 border-nb-border rounded-full px-3 py-1 text-xs font-bold shadow-brutal-sm transition-all duration-200 active:shadow-none active:translate-x-0.5 active:translate-y-0.5"
            data-testid="plan-chip"
            @click="router.push({ name: 'plan' })"
          >
            <span class="material-icons text-sm!">event_note</span>
            {{ t("plan.chip", { label: plannedSession.label }) }}
          </button>

          <!-- Workout Name -->
          <div class="floating-label-container">
            <input
              id="workout-name"
              v-model="workout.name"
              type="text"
              class="floating-input"
              :placeholder="t('workout.namePlaceholder')"
            />
            <label for="workout-name" class="floating-label">
              {{ t("workout.name") }}
            </label>
          </div>

          <!-- Started/Ended Date Fields (only for workouts, not templates) -->
          <!-- Side by side also on a phone, so the inputs keep inside their half -->
          <div v-if="!isTemplate" class="grid grid-cols-2 gap-3" data-testid="workout-times">
            <div class="floating-label-container min-w-0">
              <input
                id="workout-started"
                v-model="startedDatetime"
                type="datetime-local"
                class="floating-input datetime-fixed datetime-half"
              />
              <label
                for="workout-started"
                class="floating-label datetime-label-fixed left-3!"
              >
                {{ t("workout.started") }}
              </label>
            </div>

            <div class="floating-label-container min-w-0">
              <input
                id="workout-ended"
                v-model="endedDatetime"
                type="datetime-local"
                class="floating-input datetime-fixed datetime-half"
              />
              <label
                for="workout-ended"
                class="floating-label datetime-label-fixed left-3!"
              >
                {{ t("workout.ended") }}
              </label>
            </div>
          </div>

          <!-- Workout Notes -->
          <div class="floating-label-container">
            <textarea
              id="workout-notes"
              v-model="workout.notes"
              rows="3"
              class="floating-textarea"
              :placeholder="t('workout.notesPlaceholder')"
            ></textarea>
            <label for="workout-notes" class="floating-label">
              {{ t("workout.notes") }}
            </label>
          </div>
        </NeoPanel>

        <!-- Exercises -->
        <div class="space-y-6">
          <NeoPanel
            v-for="(exercise, exerciseIndex) in workout.exercises"
            :key="exerciseIndex"
            padding="none"
            class="relative"
          >
            <!-- Sticky Exercise Header -->
            <div
              class="sticky top-(--header-height) z-10 bg-nb-bg dark:bg-zinc-700 border-b-2 border-nb-border pb-4"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div
                    class="text-xl font-bold text-black dark:text-white truncate"
                  >
                    {{ exercise.name }}
                  </div>
                  <!-- Intensity toggle -->
                  <button
                    type="button"
                    :class="[
                      'mt-1 inline-flex items-center gap-1 border-2 border-nb-border rounded-full px-2 py-0.5 text-xs font-bold shadow-brutal-sm transition-all duration-200 active:shadow-none active:translate-x-0.5 active:translate-y-0.5',
                      intensityClass(exercise.intensity),
                    ]"
                    :title="t('exercise.intensity.label')"
                    :data-testid="`intensity-toggle-${exerciseIndex}`"
                    @click="cycleIntensity(exerciseIndex)"
                  >
                    <span class="material-icons text-sm">bolt</span>
                    {{
                      t(`exercise.intensity.${exercise.intensity || "any"}`)
                    }}
                  </button>
                  <!-- Warm up ramp up to the first working set -->
                  <button
                    v-if="!isTemplate && warmupRamps(exercise).length"
                    type="button"
                    class="mt-1 ml-1 inline-flex items-center gap-1 border-2 border-nb-border rounded-full px-2 py-0.5 text-xs font-bold shadow-brutal-sm bg-orange-300 text-black transition-all duration-200 active:shadow-none active:translate-x-0.5 active:translate-y-0.5"
                    :data-testid="`warmup-chip-${exerciseIndex}`"
                    @click="warmupFor = exerciseIndex"
                  >
                    <span class="material-icons text-sm">trending_up</span>
                    {{ t("warmup.chip") }}
                  </button>
                </div>
                <div class="flex items-center space-x-2 shrink-0">
                  <NeoButton
                    v-if="!isTemplate"
                    variant="secondary"
                    size="sm"
                    class="w-8 h-8 !px-0 !py-0 rounded-full"
                    :aria-label="t('rest.startNow')"
                    :title="t('rest.startNow')"
                    :data-testid="`rest-start-${exerciseIndex}`"
                    @click="startRest(exerciseIndex)"
                  >
                    <template #icon>
                      <span class="material-icons">timer</span>
                    </template>
                  </NeoButton>
                  <NeoButton
                    variant="secondary"
                    size="sm"
                    class="w-8 h-8 !px-0 !py-0 rounded-full"
                    @click="openExerciseStats(exerciseIndex)"
                  >
                    <template #icon>
                      <span class="material-icons">bar_chart</span>
                    </template>
                  </NeoButton>
                  <DestructiveButton
                    :confirm-text="t('workout.delete')"
                    size="sm"
                    class="w-8 h-8 !px-0 !py-0 rounded-full"
                    icon-only
                    @confirm="removeExercise(exerciseIndex)"
                  >
                    <template #icon>
                      <span class="material-icons">delete</span>
                    </template>
                  </DestructiveButton>
                </div>
              </div>
            </div>

            <!-- The plan's cues for this exercise -->
            <p
              v-if="plannedExercise(exercise)?.notes"
              class="mt-3 px-1 flex gap-1 text-sm italic text-black dark:text-white opacity-80 whitespace-pre-line"
              data-testid="planned-notes"
            >
              <span class="material-icons text-base! not-italic">lightbulb</span>
              <span>{{ plannedExercise(exercise)!.notes }}</span>
            </p>

            <!-- Last time summary -->
            <div
              v-if="!isTemplate && getLastTimeSummary(exercise)"
              class="mt-3 px-1 text-sm text-black dark:text-white"
            >
              <span class="font-semibold opacity-70">
                {{
                  t("exercise.lastTime", {
                    date: d(getLastTimeSummary(exercise)!.date, "short"),
                  })
                }}
              </span>
              <span class="ml-1 font-bold text-purple-600 dark:text-purple-400">
                {{ getLastTimeSummary(exercise)!.sets }}
              </span>
            </div>

            <!-- Scrollable Sets Area -->
            <div class="pt-4 px-[2px]">
              <div class="flex flex-col gap-3">
                <!-- Use Cardio Set Editor for cardio exercises -->
                <template v-if="exercise.type === 'cardio'">
                  <CardioSetEditor
                    v-for="(set, setIndex) in exercise.sets"
                    :key="`cardio-${setIndex}`"
                    :ref="(el) => registerSetEditor(exerciseIndex, setIndex, el)"
                    :set="set"
                    :exercise="exercise"
                    :exercise-index="exerciseIndex"
                    :set-index="setIndex"
                    :set-number="
                      getSetNumber(exercise.sets, setIndex, exercise, set)
                    "
                    :distance-unit="distanceUnit"
                    @toggle-set-type="toggleSetType(exerciseIndex, setIndex)"
                    @update:distance="
                      updateSetField(
                        exerciseIndex,
                        setIndex,
                        'distance',
                        $event,
                      )
                    "
                    @update:time="
                      updateSetField(exerciseIndex, setIndex, 'time', $event)
                    "
                    @update:rpe="
                      updateSetField(exerciseIndex, setIndex, 'rpe', $event)
                    "
                    @update:notes="
                      updateSetField(exerciseIndex, setIndex, 'notes', $event)
                    "
                    @add-set="addSet(exerciseIndex)"
                    @delete-set="deleteSet(exerciseIndex, setIndex)"
                  />
                </template>

                <!-- Use Strength Set Editor for strength exercises -->
                <template v-else>
                  <template
                    v-for="(set, setIndex) in exercise.sets"
                    :key="`strength-${setIndex}`"
                  >
                  <!-- Warm ups that are done fold into one row -->
                  <button
                    v-if="!isTemplate && setIndex === 0 && folded(exercise, exerciseIndex).length > 0"
                    type="button"
                    class="flex items-center gap-3 p-2 text-left bg-nb-overlay border-2 border-nb-border rounded-lg shadow-brutal-sm text-black dark:bg-zinc-800 dark:text-white"
                    :aria-expanded="expandedWarmups.has(exerciseIndex)"
                    :data-testid="`warmup-summary-${exerciseIndex}`"
                    @click="toggleWarmupsExpanded(exerciseIndex)"
                  >
                    <span class="w-9 h-9 shrink-0 border-2 border-nb-border rounded-full flex items-center justify-center text-sm font-bold bg-orange-500 text-white">W</span>
                    <span class="flex-1 min-w-0">
                      <span class="block font-bold">{{ t("warmup.count", folded(exercise, exerciseIndex).length) }}</span>
                      <span class="block text-xs opacity-70">{{ warmupRange(exercise) }}</span>
                    </span>
                    <span class="material-icons">{{ expandedWarmups.has(exerciseIndex) ? "expand_less" : "expand_more" }}</span>
                  </button>
                  <StrengthSetEditor
                    v-if="!isFolded(exercise, exerciseIndex, setIndex)"
                    :ref="(el) => registerSetEditor(exerciseIndex, setIndex, el)"
                    :set="set"
                    :exercise="exercise"
                    :exercise-index="exerciseIndex"
                    :set-index="setIndex"
                    :set-number="
                      getSetNumber(exercise.sets, setIndex, exercise, set)
                    "
                    :weight-unit="weightUnit"
                    :is-weight-record="
                      Boolean(
                        isNumberedSet(set) &&
                          set.weight &&
                          isWeightRecord(exercise.name, set.weight, set.arm),
                      )
                    "
                    :is-rep-record="
                      Boolean(
                        isNumberedSet(set) &&
                          set.reps &&
                          set.weight &&
                          isRepRecord(
                            exercise.name,
                            set.weight,
                            set.reps,
                            set.arm,
                          ),
                      )
                    "
                    :previous-reps="
                      set.weight
                        ? getPreviousReps(exercise, set.weight, set.arm)
                        : null
                    "
                    :highest-reps="
                      set.weight
                        ? getHighestReps(exercise.name, set.weight, set.arm)
                        : null
                    "
                    :max-percentage="
                      getMaxPercentage(exercise.name, set.weight, set.arm)
                    "
                    :target="targetOf(set)"
                    :target-weight="targetWeightOf(exercise, set)"
                    :track-done="!isTemplate"
                    @focusin="editingSet = `${exerciseIndex}/${setIndex}`"
                    @focusout="editingSet = null"
                    @toggle-set-type="toggleSetType(exerciseIndex, setIndex)"
                    @pick-set-type="setTypePicker = { exerciseIndex, setIndex }"
                    @toggle-done="toggleDone(exerciseIndex, setIndex)"
                    @update:weight="
                      updateSetField(exerciseIndex, setIndex, 'weight', $event)
                    "
                    @update:reps="
                      updateSetField(exerciseIndex, setIndex, 'reps', $event)
                    "
                    @update:time="
                      updateSetField(exerciseIndex, setIndex, 'time', $event)
                    "
                    @update:rpe="
                      updateSetField(exerciseIndex, setIndex, 'rpe', $event)
                    "
                    @update:arm="
                      updateSetField(exerciseIndex, setIndex, 'arm', $event)
                    "
                    @update:notes="
                      updateSetField(exerciseIndex, setIndex, 'notes', $event)
                    "
                    @update:nearest="
                      updateSetField(exerciseIndex, setIndex, 'nearest', $event)
                    "
                    @add-set="addSet(exerciseIndex)"
                    @delete-set="deleteSet(exerciseIndex, setIndex)"
                  />
                  </template>
                </template>
              </div>

              <!-- Total Volume Display -->
              <div
                v-if="
                  exercise.type === 'strength' && getTotalVolume(exercise) > 0
                "
                class="mt-3 text-right"
              >
                <div class="text-md">
                  {{ t("exercise.totalVolume") }}
                  <span class="font-bold text-purple-600 dark:text-purple-400">{{ getTotalVolume(exercise) }} {{ weightUnit }}</span>
                </div>
              </div>

              <!-- The plan's sets that were deleted, put back linked to their targets -->
              <NeoButton
                v-if="missingFor(exercise).length"
                variant="secondary"
                class="mt-4 w-full"
                :data-testid="`restore-planned-${exerciseIndex}`"
                @click="restorePlanned(exerciseIndex)"
              >
                <template #icon>
                  <span class="material-icons">restore</span>
                </template>
                {{ t("plan.restoreSets", { count: missingFor(exercise).length }, missingFor(exercise).length) }}
              </NeoButton>

              <!-- Add Set Button -->
              <NeoButton
                variant="primary"
                class="mt-4 w-full"
                @click="addSet(exerciseIndex)"
              >
                <template #icon>
                  <span class="material-icons">add</span>
                </template>
                {{ t("workout.addSet") }}
              </NeoButton>
            </div>
          </NeoPanel>

          <!-- Add Exercise Button -->
          <NeoButton
            variant="primary"
            size="lg"
            full-width
            data-testid="add-exercise-button"
            @click="showExerciseSelector = true"
          >
            <template #icon>
              <span class="material-icons">add</span>
            </template>
            {{ t("workout.addExercise") }}
          </NeoButton>

          <!-- Finish, which completes the planned session of a planned workout -->
          <NeoButton
            v-if="!isTemplate && !workout.ended"
            :variant="workout.plannedSessionId ? 'success' : 'secondary'"
            :size="workout.plannedSessionId ? 'lg' : 'md'"
            full-width
            data-testid="finish-workout"
            @click="finishWorkout"
          >
            <template #icon>
              <span class="material-icons">flag</span>
            </template>
            {{ t("plan.finishWorkout") }}
          </NeoButton>

          <PlanComparison
            v-if="
              !isTemplate && workout.plannedSessionId && workout.ended
            "
            :session-id="workout.plannedSessionId"
            :weight-unit="weightUnit"
            :revision="workout.revision"
          />
        </div>
      </div>
    </div>

    <!-- Exercise Selector Modal -->
    <ExerciseSelector
      v-if="showExerciseSelector"
      :workout-name="workout.name"
      :workout-id="workout.id"
      @close="showExerciseSelector = false"
      @select="addExercise"
    />

    <!-- Set type list, from a long press on a set's badge -->
    <SetTypeSheet
      v-if="pickerSet"
      :current="pickerSet.type"
      :set-number="pickerNumber"
      @close="setTypePicker = null"
      @pick="pickSetType"
    />

    <!-- Warm up ramp of an exercise -->
    <WarmupSheet
      v-if="warmupExercise && warmupRamps(warmupExercise).length"
      :ramps="warmupRamps(warmupExercise)"
      :weight-unit="weightUnit"
      :increment="warmupIncrement(warmupExercise)"
      :sets="warmupExercise.sets"
      :initial-count="warmupCount(warmupExercise)"
      @close="warmupFor = null"
      @toggle="toggleWarmup(warmupFor!, $event)"
      @log-all="logAllWarmups(warmupFor!, $event)"
    />

    <!-- Exercise Stats Modal -->
    <ExerciseStats
      v-if="selectedExerciseForStats"
      :exercise="selectedExerciseForStats"
      :is-open="showExerciseStats"
      @close="
        showExerciseStats = false;
        selectedExerciseForStats = null;
      "
    />
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  onMounted,
  onUnmounted,
  computed,
  watch,
  nextTick,
  defineAsyncComponent,
  type ComponentPublicInstance,
} from "vue";
import { useRouter, useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { useHead } from "@unhead/vue";
import {
  getWorkout,
  getWorkoutTemplate,
  saveWorkout as saveWorkoutToDB,
  deleteWorkout,
  deleteWorkoutTemplate,
  saveWorkoutTemplate,
  toWorkoutExercise,
  getSetting,
} from "@/api/data";
import { getPlannedSession } from "@/api/plans";
import { ApiError } from "@/api";
import ExerciseSelector from "@/components/ExerciseSelector.vue";
import NeoButton from "@/components/NeoButton.vue";
import NeoPanel from "@/components/NeoPanel.vue";
import BottomSheet from "@/components/BottomSheet.vue";
import NeoHeader from "@/components/NeoHeader.vue";
import DestructiveButton from "@/components/DestructiveButton.vue";
import StrengthSetEditor from "@/components/StrengthSetEditor.vue";
import CardioSetEditor from "@/components/CardioSetEditor.vue";
import PlanComparison from "@/components/PlanComparison.vue";
import { useToast } from "@/composables/useToast";
import { useDelayedFlag } from "@/composables/useDelayedFlag";
import { useUnits } from "@/composables/useUnits";
import { useExerciseHistory } from "@/composables/useExerciseHistory";
import { INTENSITIES, formatEntrySets } from "@/utils/exerciseHistory";
import { copyExercise } from "@/utils/copyExercise";
import {
  formatSetTarget,
  missingSlots,
  plannedSlots,
  slotPosition,
  targetWeightFor,
  type DominantArm,
  type PlannedSlot,
} from "@/utils/plan";
import SetTypeSheet from "@/components/SetTypeSheet.vue";
import WarmupSheet, { type WarmupRamp } from "@/components/WarmupSheet.vue";
import { loadRestSettings, useRestTimer } from "@/composables/useRestTimer";
import {
  SET_TYPE_LETTER,
  findWarmup,
  foldedWarmups,
  isLogged,
  isNumberedSet,
  warmupInsertIndex,
  weightIncrement,
  type WarmupStep,
} from "@/utils/sets";
import { FIRST_SAVE_STATE } from "@/utils/viewKey";
import type {
  DateLike,
  Exercise,
  Intensity,
  PlannedExercise,
  PlannedSession,
  SetType,
  Target,
  Workout,
  WorkoutExercise,
  WorkoutSet,
  WorkoutTemplate,
} from "@/types/domain";

// Chart.js comes with the stats popup, so it only loads when one opens
const ExerciseStats = defineAsyncComponent(
  () => import("@/components/ExerciseStats.vue"),
);

/** A set editor as handed to a function ref, a component instance or an element */
type SetEditorRef = Element | ComponentPublicInstance;

interface LastTimeSummary {
  date: Date;
  sets: string;
  intensity: Intensity | null;
}

const router = useRouter();
const route = useRoute();
const rest = useRestTimer();
const { t, d } = useI18n();
const { showSuccess, showError } = useToast();

const props = defineProps<{
  id?: string;
}>();

// A new workout has no id until the server assigns one on first save
const workout = ref<Workout>({
  name: "",
  started: new Date(),
  ended: null,
  notes: "",
  exercises: [],
});

const saving = ref(false);
const showSaving = useDelayedFlag(saving);
const showContextMenu = ref(false);
const showExerciseSelector = ref(false);
const showExerciseStats = ref(false);
const selectedExerciseForStats = ref<WorkoutExercise | null>(null);
const isInitialLoad = ref(true);
const setEditorRefs = new Map<string, SetEditorRef>();
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingSave = false;
// The editable fields as last loaded or saved. Server assigned fields such as
// the revision change after a save without being edits, so autosave compares
// against this instead of reacting to every change.
let lastSnapshot = "";

// The planned session a planned workout was started from
const plannedSession = ref<PlannedSession | null>(null);
const dominantArm = ref<DominantArm>("right");

const { weightUnit, distanceUnit } = useUnits();
const {
  loadHistory,
  getMaxPercentage,
  getPreviousReps,
  getHighestReps,
  isRepRecord,
  isWeightRecord,
  getLastTime,
} = useExerciseHistory(workout);

const isNew = computed(() => !props.id);
const isTemplate = computed(() => route.name === "template-edit");
const heading = computed(() =>
  isTemplate.value
    ? t(isNew.value ? "templates.new" : "templates.edit")
    : t(isNew.value ? "workout.new" : "workout.edit"),
);

// Set dynamic page title
useHead({
  title: () => {
    const entityName =
      workout.value.name ||
      t(isTemplate.value ? "templates.unnamed" : "workout.unnamed");
    const newKey = isTemplate.value ? "templates.new" : "workout.new";
    const editKey = isTemplate.value ? "templates.edit" : "workout.edit";
    const prefix = isNew.value ? t(newKey) : t(editKey);
    return `${prefix}${isNew.value ? "" : `: ${entityName}`}`;
  },
});

/**
 * Computed property for started datetime input
 */
const startedDatetime = computed<string>({
  get: () => formatDatetimeLocal(workout.value.started),
  set: (value) => {
    workout.value.started = value ? new Date(value) : new Date();
  },
});

/**
 * Computed property for ended datetime input
 */
const endedDatetime = computed<string>({
  get: () =>
    workout.value.ended ? formatDatetimeLocal(workout.value.ended) : "",
  set: (value) => {
    workout.value.ended = value ? new Date(value) : null;
  },
});

/**
 * Format date for datetime-local input
 */
function formatDatetimeLocal(date: DateLike | null | undefined): string {
  if (!date) return "";
  const d = new Date(date);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

/**
 * Load existing workout or template data
 */
async function loadWorkout(): Promise<void> {
  if (props.id) {
    try {
      if (isTemplate.value) {
        const data = await getWorkoutTemplate(props.id);
        if (data) {
          // Templates have no dates, the editor still wants them set
          workout.value = { ...data, started: new Date(), ended: null };
        }
      } else {
        const data = await getWorkout(props.id);
        if (data) {
          workout.value = {
            ...data,
            started: data.started ? new Date(data.started) : new Date(),
            ended: data.ended ? new Date(data.ended) : null,
          };
        }
      }
      lastSnapshot = snapshot(workout.value);
    } catch (error) {
      console.error(
        isTemplate.value ? t("templates.loadError") : t("workout.loadError"),
        error,
      );
    }
  }
}

/**
 * Load the planned session of a planned workout, for its targets and cues
 */
async function loadPlannedSession(): Promise<void> {
  const id = workout.value.plannedSessionId;
  if (!id || isTemplate.value) return;
  try {
    const [session, arm] = await Promise.all([
      getPlannedSession(id),
      getSetting<DominantArm>("dominantArm", "right"),
    ]);
    plannedSession.value = session ?? null;
    dominantArm.value = arm;
  } catch (error) {
    console.error("Error loading planned session:", error);
  }
}

const plannedExercises = computed(
  () =>
    new Map(
      (plannedSession.value?.exercises ?? []).map((planned) => [
        planned.id,
        planned,
      ]),
    ),
);

const targets = computed(
  () =>
    new Map(
      (plannedSession.value?.exercises ?? []).flatMap((planned) =>
        planned.targets.map((target) => [target.id, target] as const),
      ),
    ),
);

function plannedExercise(exercise: WorkoutExercise): PlannedExercise | undefined {
  return exercise.plannedExerciseId
    ? plannedExercises.value.get(exercise.plannedExerciseId)
    : undefined;
}

function targetOf(set: WorkoutSet): Target | null {
  return (set.targetId && targets.value.get(set.targetId)) || null;
}

/**
 * The weight a set is planned at, the off arm's share on single arm exercises
 */
function targetWeightOf(exercise: WorkoutExercise, set: WorkoutSet): number | null {
  const target = targetOf(set);
  if (!target) return null;
  return targetWeightFor(target, plannedExercise(exercise), set.arm, dominantArm.value);
}

/**
 * End the workout now, the autosave takes it from there
 */
function finishWorkout(): void {
  workout.value.ended = new Date();
}

/**
 * The fields the user edits, serialized for comparison
 */
function snapshot(data: Workout): string {
  return JSON.stringify({
    name: data.name,
    started: data.started,
    ended: data.ended,
    notes: data.notes,
    exercises: data.exercises,
  });
}

/**
 * Save workout or template to the server
 */
async function saveWorkout(): Promise<void> {
  // A save is already running, remember to run again once it finishes so
  // edits made during the save are not lost
  if (saving.value) {
    pendingSave = true;
    return;
  }

  // The id is set as soon as the first save returns, which is earlier than
  // the route catching up
  const wasNew = !workout.value.id;

  try {
    saving.value = true;
    const sentSnapshot = snapshot(workout.value);

    // Plain deep copy without reactive proxies, dates become ISO strings
    const data: Workout = JSON.parse(JSON.stringify(workout.value));

    if (isTemplate.value) {
      const saved = await saveWorkoutTemplate(data);
      lastSnapshot = sentSnapshot;
      Object.assign(workout.value, {
        id: saved.id,
        created: saved.created,
        updated: saved.updated,
      });
      if (wasNew) {
        router.replace({ name: "template-edit", params: { id: saved.id! }, state: FIRST_SAVE_STATE });
      }
    } else {
      const saved = await saveWorkoutToDB(data);
      lastSnapshot = sentSnapshot;
      Object.assign(workout.value, {
        id: saved.id,
        revision: saved.revision,
        created: saved.created,
        updated: saved.updated,
      });
      if (wasNew) {
        router.replace({ name: "workout-edit", params: { id: saved.id! }, state: FIRST_SAVE_STATE });
      }    }
  } catch (error) {
    if (error instanceof ApiError && error.code === "stale_revision") {
      // Another device saved first. Its version wins and the edits made here
      // since the last load are dropped, merging them is not attempted.
      showError(t("workout.staleRevision"));
      pendingSave = false;
      if (saveTimeout) clearTimeout(saveTimeout);
      await loadWorkout();
    } else {
      console.error("Error saving:", error);
      showError(
        isTemplate.value ? t("templates.saveError") : t("workout.saveError"),
      );
    }
  } finally {
    saving.value = false;
    if (pendingSave) {
      pendingSave = false;
      saveWorkout();
    }
  }
}

/**
 * Debounced auto-save function
 */
function debouncedSave(): void {
  // Skip auto-save during initial load
  if (isInitialLoad.value) return;

  // Nothing the user edits has changed, e.g. a save just set the revision
  if (snapshot(workout.value) === lastSnapshot) return;

  // Skip auto-save if workout has no name and no exercises (empty workout)
  if (!workout.value.name.trim() && workout.value.exercises.length === 0) {
    return;
  }

  // Clear existing timeout
  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }

  // Set new timeout for 1 second debounce
  saveTimeout = setTimeout(() => {
    saveWorkout();
  }, 1000);
}

/**
 * Add a new exercise to the workout
 */
function addExercise(exercise: Exercise): void {
  workout.value.exercises.push(toWorkoutExercise(exercise, [createNewSet()]));
  showExerciseSelector.value = false;
}

/**
 * Remove an exercise from the workout
 */
function removeExercise(exerciseIndex: number): void {
  workout.value.exercises.splice(exerciseIndex, 1);
}

/**
 * Delete a set from an exercise
 */
function deleteSet(exerciseIndex: number, setIndex: number): void {
  // Indexes come from rendering the exercise list, so the exercise exists
  const exercise = workout.value.exercises[exerciseIndex]!;

  // Don't delete if it's the only set in the exercise
  if (exercise.sets.length <= 1) {
    return;
  }

  exercise.sets.splice(setIndex, 1);
}

/**
 * The plan's sets this exercise has lost, e.g. by a delete, in plan order
 */
function missingFor(exercise: WorkoutExercise): PlannedSlot[] {
  const planned = plannedExercise(exercise);
  return planned ? missingSlots(planned, exercise.sets, dominantArm.value) : [];
}

/**
 * Put a planned set back where the plan has it, linked to its target so it
 * counts for the plan. Returns its index.
 */
function insertSlot(exercise: WorkoutExercise, slot: PlannedSlot): number {
  const order = plannedSlots(plannedExercise(exercise)!, dominantArm.value);
  const at = slotPosition(slot, exercise.sets, order);
  exercise.sets.splice(at, 0, { ...createNewSet(), arm: slot.arm, targetId: slot.targetId, targetSeq: slot.targetSeq });
  return at;
}

/**
 * Put back every planned set the exercise has lost
 */
function restorePlanned(exerciseIndex: number): void {
  const exercise = workout.value.exercises[exerciseIndex]!;
  for (const slot of missingFor(exercise)) insertSlot(exercise, slot);
}

/**
 * Add a set to an exercise. While a planned set is missing it comes back
 * first, so a set added by hand still counts for the plan.
 */
function addSet(exerciseIndex: number): void {
  const exercise = workout.value.exercises[exerciseIndex]!;
  const [missing] = missingFor(exercise);
  let newSetIndex = exercise.sets.length;
  if (missing) newSetIndex = insertSlot(exercise, missing);
  else exercise.sets.push(createNewSet());

  // Focus the first input of the new set once it is rendered
  nextTick(() => {
    const editor = setEditorRefs.get(`${exerciseIndex}-${newSetIndex}`);
    if (isFocusable(editor)) editor.focus();
  });
}

/**
 * True when the set editor exposes a focus method
 */
function isFocusable(
  editor: SetEditorRef | undefined,
): editor is SetEditorRef & { focus: () => void } {
  return typeof (editor as { focus?: unknown } | undefined)?.focus === "function";
}

/**
 * Track set editor component instances so new sets can be focused
 * @param el - Component instance, or null when unmounted
 */
function registerSetEditor(
  exerciseIndex: number,
  setIndex: number,
  el: SetEditorRef | null,
): void {
  const key = `${exerciseIndex}-${setIndex}`;
  if (el) {
    setEditorRefs.set(key, el);
  } else {
    setEditorRefs.delete(key);
  }
}

/**
 * Cycle an exercise's intensity tag: none -> heavy -> light -> none
 */
function cycleIntensity(exerciseIndex: number): void {
  const exercise = workout.value.exercises[exerciseIndex]!;
  const current = exercise.intensity
    ? INTENSITIES.indexOf(exercise.intensity)
    : -1;
  exercise.intensity =
    current === INTENSITIES.length - 1 ? null : (INTENSITIES[current + 1] ?? null);
}

/**
 * Tailwind classes for the intensity pill
 */
function intensityClass(intensity: Intensity | null | undefined): string {
  if (intensity === "heavy") return "bg-red-400 text-black";
  if (intensity === "light") return "bg-sky-300 text-black";
  return "bg-nb-overlay text-black opacity-60 dark:bg-zinc-800 dark:text-white";
}

/**
 * Summary of the last time this exercise was done (within the compare scope)
 */
function getLastTimeSummary(exercise: WorkoutExercise): LastTimeSummary | null {
  const entry = getLastTime(exercise);
  if (!entry) return null;
  const sets = formatEntrySets(entry, { type: exercise.type });
  return sets ? { date: entry.date, sets, intensity: entry.intensity } : null;
}

/**
 * Create a new empty set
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
 * Toggle set type between regular and warmup
 */
function toggleSetType(exerciseIndex: number, setIndex: number): void {
  const set = workout.value.exercises[exerciseIndex]!.sets[setIndex]!;
  set.type = set.type === "warmup" ? "regular" : "warmup";
}

// The set whose type is being picked from the list
const setTypePicker = ref<{ exerciseIndex: number; setIndex: number } | null>(null);
const pickerSet = computed(() => {
  const at = setTypePicker.value;
  return at ? (workout.value.exercises[at.exerciseIndex]?.sets[at.setIndex] ?? null) : null;
});
const pickerNumber = computed(() => {
  const at = setTypePicker.value;
  const exercise = at ? workout.value.exercises[at.exerciseIndex] : undefined;
  return at && exercise && pickerSet.value
    ? getSetNumber(exercise.sets, at.setIndex, exercise, pickerSet.value)
    : "";
});

/**
 * Give a set the type picked from the list. A set to failure counts as RPE
 * 10 without one written down, the field only hints it.
 */
function pickSetType(type: SetType): void {
  const set = pickerSet.value;
  setTypePicker.value = null;
  if (!set) return;
  set.type = type;
}

/**
 * Tick a set off as done, which starts rest, or undo that
 */
/**
 * Names a set for the rest it starts, kept over a reload: its exercise, then
 * its plan target, else its place among its arm's working sets, or a warm
 * up's weight and reps. Warm ups coming and going do not move a working set.
 */
function restSource(exercise: WorkoutExercise, set: WorkoutSet): string {
  const arm = set.arm ?? "";
  let key: string;
  if (set.targetId) key = `t:${set.targetId}:${set.targetSeq ?? 0}:${arm}`;
  else if (set.type === "warmup") key = `w:${arm}:${Number(set.weight) || 0}x${Number(set.reps) || 0}`;
  else {
    const working = exercise.sets.filter((s) => s.type !== "warmup" && !s.targetId && (s.arm ?? "") === arm);
    key = `s:${arm}:${working.indexOf(set)}`;
  }
  return `${workout.value.id ?? "new"}/${exercise.exerciseId || exercise.name}/${key}`;
}

/** Whether a rest came from this set, also when the workout got its id since */
function sameSource(rested: string, source: string): boolean {
  return rested === source || (rested.startsWith("new/") && source.endsWith(rested.slice(3)));
}

// The set whose tick started the rest, while this editor is open. After a
// reload only the source names it.
let restingSet: WorkoutSet | null = null;

function toggleDone(exerciseIndex: number, setIndex: number): void {
  const exercise = workout.value.exercises[exerciseIndex]!;
  const set = exercise.sets[setIndex]!;
  set.done = !set.done;
  if (set.done && !isTemplate.value && rest.settings.autoStart) {
    rest.start(exercise.name, nextSetLabel(exercise, setIndex), undefined, restSource(exercise, set));
    restingSet = set;
  } else if (!set.done && rest.active.value) {
    const mine = restingSet ? restingSet === set : sameSource(rest.state.source, restSource(exercise, set));
    // Taking back the set takes back its rest
    if (mine) {
      rest.skip();
      restingSet = null;
    }
  }
}

/**
 * What comes after a set, for the rest sheet: the next set not logged yet
 */
function nextSetLabel(exercise: WorkoutExercise, setIndex: number): string {
  const nextIndex = exercise.sets.findIndex((set, i) => i > setIndex && !isLogged(set, exercise.displayType));
  return setLabel(exercise, nextIndex);
}

/** A set as the rest sheet names it, e.g. "Set 2 · Left", "" for none */
function setLabel(exercise: WorkoutExercise, nextIndex: number): string {
  if (nextIndex < 0) return "";
  const next = exercise.sets[nextIndex]!;
  // The arm is said in words, so the number goes without its L or R
  const number = getSetNumber(exercise.sets, nextIndex, exercise, next).replace(/[LR]$/, "");
  const target = targetOf(next);
  const what = target
    ? formatSetTarget(target, { unit: weightUnit.value, to: t("plan.to"), weight: targetWeightOf(exercise, next) })
    : t("rest.nextSet", { set: number });
  const arm = next.arm === "left" || next.arm === "right" ? ` · ${t(`exercise.arms.${next.arm}`)}` : "";
  return `${what}${target ? ` · ${t("rest.nextSet", { set: number })}` : ""}${arm}`;
}

// The set being typed in, "exercise/set", which does not fold away under the
// fingers once it counts as logged
const editingSet = ref<string | null>(null);

/** The logged warm ups that fold, all but one being typed in */
function folded(exercise: WorkoutExercise, exerciseIndex: number): number[] {
  const [e, s] = (editingSet.value ?? "-1/-1").split("/").map(Number);
  return foldedWarmups(exercise.sets, exercise.displayType, e === exerciseIndex ? s : -1);
}

/**
 * Rest from the exercise's header: for the first set not logged yet, and
 * again from the start when a rest is running
 */
function startRest(exerciseIndex: number): void {
  const exercise = workout.value.exercises[exerciseIndex]!;
  const next = exercise.sets.findIndex((set) => !isLogged(set, exercise.displayType));
  rest.start(exercise.name, setLabel(exercise, next));
  restingSet = null;
}

// Warm up ramps: the exercise whose sheet is open, and which summaries are open
const warmupFor = ref<number | null>(null);
const warmupExercise = computed(() =>
  warmupFor.value === null ? null : (workout.value.exercises[warmupFor.value] ?? null),
);
const expandedWarmups = ref(new Set<number>());

function toggleWarmupsExpanded(exerciseIndex: number): void {
  const next = new Set(expandedWarmups.value);
  if (!next.delete(exerciseIndex)) next.add(exerciseIndex);
  expandedWarmups.value = next;
}

function isFolded(exercise: WorkoutExercise, exerciseIndex: number, setIndex: number): boolean {
  return !isTemplate.value && !expandedWarmups.value.has(exerciseIndex) && folded(exercise, exerciseIndex).includes(setIndex);
}

/** The folded warm ups' weights, e.g. 15 to 25 kg, or per arm: L 15 to 25 kg · R 20 to 30 kg */
function warmupRange(exercise: WorkoutExercise): string {
  const folded = foldedWarmups(exercise.sets, exercise.displayType).map((i) => exercise.sets[i]!);
  const range = (sets: WorkoutSet[]) => {
    const weights = sets.map((set) => Number(set.weight) || 0);
    const low = Math.min(...weights);
    const high = Math.max(...weights);
    return low === high ? `${low} ${weightUnit.value}` : t("warmup.range", { low, high, unit: weightUnit.value });
  };
  if (folded.length === 0) return "";
  const arms = warmupArmOrder().filter((arm) => folded.some((set) => set.arm === arm));
  if (!exercise.singleArm || arms.length === 0) return range(folded);
  const rest = folded.filter((set) => set.arm !== "left" && set.arm !== "right");
  return [
    ...arms.map((arm) => `${arm === "left" ? "L" : "R"} ${range(folded.filter((set) => set.arm === arm))}`),
    ...(rest.length ? [range(rest)] : []),
  ].join(" · ");
}

/** Left and right, the dominant arm first */
function warmupArmOrder(): ("left" | "right")[] {
  return dominantArm.value === "left" ? ["left", "right"] : ["right", "left"];
}

/**
 * The ramps a warm up leads up: to the first working set, logged or planned,
 * and on a single arm exercise one per arm to that arm's own first working
 * set, since the arms can differ a lot. None without a working weight.
 */
function warmupRamps(exercise: WorkoutExercise): WarmupRamp[] {
  if (exercise.type !== "strength") return [];
  const weightOf = (set: WorkoutSet) => Number(set.weight) || targetWeightOf(exercise, set) || 0;
  const working = exercise.sets.filter((s) => s.type !== "warmup" && weightOf(s) > 0);
  if (exercise.singleArm) {
    const perArm = warmupArmOrder()
      .map((arm) => ({ arm, set: working.find((s) => s.arm === arm) }))
      .filter((ramp) => ramp.set)
      .map(({ arm, set }) => ({ arm, workingWeight: weightOf(set!) }));
    if (perArm.length) return perArm;
    // Sets without an arm warm up both arms at once
    return working.length ? [{ arm: "both", workingWeight: weightOf(working[0]!) }] : [];
  }
  return working.length ? [{ arm: "", workingWeight: weightOf(working[0]!) }] : [];
}

function warmupIncrement(exercise: WorkoutExercise): number {
  const weights = [
    ...exercise.sets.filter((s) => s.type !== "warmup").map((s) => Number(s.weight) || 0),
    ...(getLastTime(exercise)?.sets ?? []).map((s) => Number(s.weight) || 0),
  ];
  const lightest = Math.min(...warmupRamps(exercise).map((ramp) => ramp.workingWeight));
  return weightIncrement(weights, weightUnit.value, Number.isFinite(lightest) ? lightest : 0);
}

/** As many steps as were logged already or last time, per arm, 4 otherwise */
function warmupCount(exercise: WorkoutExercise): number {
  const count = (sets: { type?: string; arm?: string }[] = []) => {
    const perArm = new Map<string, number>();
    for (const s of sets) if (s.type === "warmup") perArm.set(s.arm ?? "", (perArm.get(s.arm ?? "") ?? 0) + 1);
    return Math.max(0, ...perArm.values());
  };
  const logged = count(exercise.sets) || count(getLastTime(exercise)?.sets) || 4;
  return Math.min(6, Math.max(3, logged));
}

function warmupSet(exerciseIndex: number, step: WarmupStep): WorkoutSet {
  const singleArm = workout.value.exercises[exerciseIndex]!.singleArm;
  return {
    ...createNewSet(),
    type: "warmup",
    weight: step.weight,
    reps: step.reps,
    arm: step.arm ?? (singleArm ? "both" : ""),
    done: true,
  };
}

/**
 * Log a warm up step as a set before the working sets, or take it back out
 */
function toggleWarmup(exerciseIndex: number, step: WarmupStep): void {
  const sets = workout.value.exercises[exerciseIndex]!.sets;
  const at = findWarmup(sets, step);
  if (at >= 0) sets.splice(at, 1);
  else sets.splice(warmupInsertIndex(sets, step.weight, step.arm), 0, warmupSet(exerciseIndex, step));
  orderWarmups(sets);
}

/** The warm ups up front, the dominant arm's first, each arm lighter first */
function orderWarmups(sets: WorkoutSet[]): void {
  let end = 0;
  while (end < sets.length && sets[end]!.type === "warmup") end++;
  const order = warmupArmOrder();
  const rank = (set: WorkoutSet) => {
    const at = order.indexOf(set.arm as "left" | "right");
    return at < 0 ? order.length : at;
  };
  const ordered = sets.slice(0, end).sort((a, b) => rank(a) - rank(b) || (Number(a.weight) || 0) - (Number(b.weight) || 0));
  sets.splice(0, end, ...ordered);
}

function logAllWarmups(exerciseIndex: number, steps: WarmupStep[]): void {
  const sets = workout.value.exercises[exerciseIndex]!.sets;
  for (const step of steps) {
    if (findWarmup(sets, step) < 0) sets.splice(warmupInsertIndex(sets, step.weight, step.arm), 0, warmupSet(exerciseIndex, step));
  }
  orderWarmups(sets);
  warmupFor.value = null;
}

/**
 * Update a specific field in a set
 */
function updateSetField<K extends keyof WorkoutSet>(
  exerciseIndex: number,
  setIndex: number,
  field: K,
  value: WorkoutSet[K],
): void {
  workout.value.exercises[exerciseIndex]!.sets[setIndex]![field] = value;
}

/**
 * Get display number for a set
 * @param sets - All sets for the exercise
 * @param setIndex - Index of the current set
 * @param exercise - The exercise object
 * @param currentSet - The current set object
 * @returns Set number display
 */
function getSetNumber(
  sets: WorkoutSet[],
  setIndex: number,
  exercise: WorkoutExercise,
  currentSet: WorkoutSet,
): string {
  const set = sets[setIndex]!;
  // Single arm sets count per arm and say which
  const sameArm = (s: WorkoutSet) => !(exercise.singleArm && currentSet.arm) || s.arm === currentSet.arm;
  const armSuffix =
    exercise.singleArm && currentSet.arm === "left" ? "L" : exercise.singleArm && currentSet.arm === "right" ? "R" : "";
  const before = sets.slice(0, setIndex + 1).filter(sameArm);

  if (set.type === "warmup") {
    return `W${before.filter((s) => s.type === "warmup").length}${armSuffix}`;
  }
  // Failure and drop sets show their letter, failure still counts as a working set
  if (set.type === "failure" || set.type === "drop") {
    return `${SET_TYPE_LETTER[set.type]}${armSuffix}`;
  }
  return `${before.filter(isNumberedSet).length}${armSuffix}`;
}

/**
 * Calculate total volume for an exercise (sum of reps * weight for all regular sets)
 */
function getTotalVolume(exercise: WorkoutExercise): number {
  if (!exercise.sets || exercise.type !== "strength") {
    return 0;
  }

  return exercise.sets
    .filter((set) => set.type !== "warmup")
    .reduce((total, set) => {
      // Stringified so values stored as strings by older versions still count
      const weight = parseFloat(String(set.weight)) || 0;
      const reps = parseInt(String(set.reps)) || 0;
      return total + weight * reps;
    }, 0);
}

/**
 * Show exercise statistics
 */
function openExerciseStats(exerciseIndex: number): void {
  selectedExerciseForStats.value = workout.value.exercises[exerciseIndex]!;
  showExerciseStats.value = true;
}

/**
 * Duplicate the current workout
 */
async function duplicateWorkout(): Promise<void> {
  showContextMenu.value = false;

  const duplicatedWorkout: Workout = {
    name: workout.value.name || "",
    started: new Date(),
    ended: null,
    notes: workout.value.notes,
    exercises: workout.value.exercises.map((exercise) =>
      copyExercise(exercise, [createNewSet()]),
    ),
  };

  try {
    const saved = await saveWorkoutToDB(duplicatedWorkout);
    router.push({ name: "workout-edit", params: { id: saved.id! } });
  } catch (error) {
    console.error("Error duplicating workout:", error);
    showError(t("workout.duplicateError"));
  }
}

/**
 * Save current workout as template
 */
async function saveAsTemplate(): Promise<void> {
  showContextMenu.value = false;

  try {
    const templateData: WorkoutTemplate = {
      name: workout.value.name || t("workout.unnamed"),
      notes: workout.value.notes,
      exercises: workout.value.exercises.map((exercise) =>
        copyExercise(
          exercise,
          // Only keep the set fields that matter for planning
          exercise.sets.map((set) => ({
            ...createNewSet(),
            type: set.type,
            rpe: set.rpe,
            arm: set.arm,
          })),
        ),
      ),
    };

    await saveWorkoutTemplate(templateData);
    showSuccess(t("workout.templateSaved"));
  } catch (error) {
    console.error("Error saving template:", error);
    showError(t("workout.saveError"));
  }
}

/**
 * Delete workout or template (called from DestructiveButton after confirmation)
 */
async function deleteWorkoutConfirmed(): Promise<void> {
  showContextMenu.value = false;

  // The context menu is only shown for existing records, so the id is set
  const id = props.id!;

  try {
    if (isTemplate.value) {
      await deleteWorkoutTemplate(id);
      router.push({ name: "templates" });
    } else {
      await deleteWorkout(id);
      router.push({ name: "log" });
    }
  } catch (error) {
    console.error("Error deleting:", error);
    showError(
      isTemplate.value ? t("templates.deleteError") : t("workout.deleteError"),
    );
  }
}

/**
 * Go back to workout list or templates list
 */
function goBack(): void {
  router.push({ name: isTemplate.value ? "templates" : "log" });
}

onMounted(async () => {
  await loadWorkout();
  // Templates have no history to compare against. The history follows the
  // workout's exercises, so it waits for them.
  if (!isTemplate.value) {
    void loadHistory();
    void loadRestSettings();
  }
  await loadPlannedSession();

  // Allow auto-save after initial load is complete
  await nextTick();
  isInitialLoad.value = false;
});

// Watch for changes in workout data and auto-save
watch(
  workout,
  () => {
    debouncedSave();
  },
  { deep: true },
);

// Cleanup timeout on component unmount
onUnmounted(() => {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }
});
</script>
