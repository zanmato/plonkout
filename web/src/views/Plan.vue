<template>
  <div class="plan flex-1 flex flex-col">
    <NeoHeader :title="t('plan.title')">
      <template #right>
        <!-- Assistants plan the training, this is how to connect one -->
        <NeoButton
          variant="secondary"
          size="header"
          :aria-label="t('assistant.title')"
          :title="t('assistant.title')"
          data-testid="connect-assistant-button"
          @click="connectOpen = true"
        >
          <template #icon>
            <McpLogo />
          </template>
        </NeoButton>
      </template>
    </NeoHeader>
    <ConnectAssistantSheet v-if="connectOpen" @close="connectOpen = false" />

    <div class="flex-1 p-4 space-y-6">
      <div v-if="loading" class="flex items-center justify-center py-12">
        <DumbbellLoader />
      </div>

      <!-- Plans are written by an assistant, the app only follows them -->
      <NeoPanel
        v-else-if="plans.length === 0"
        class="text-center"
        data-testid="plan-empty"
      >
        <span class="material-icons text-4xl! text-black dark:text-white">
          event_note
        </span>
        <div class="text-base font-bold text-black dark:text-white mt-2">
          {{ t("plan.empty") }}
        </div>
        <p class="text-sm text-black dark:text-white opacity-70 mt-1">
          {{ t("plan.emptyDescription") }}
        </p>
      </NeoPanel>

      <template v-else>
        <!-- Plan picker, when more than one plan is active -->
        <SelectButton
          v-if="plans.length > 1"
          v-model="selectedPlanId"
          :options="planOptions"
          optionLabel="label"
          optionValue="value"
          :allowEmpty="false"
          class="w-full"
          data-testid="plan-picker"
          @change="loadDetail"
        />

        <div v-if="selectedPlan" class="text-black dark:text-white">
          <h2 class="text-xl font-bold">{{ selectedPlan.name }}</h2>
          <p
            v-if="selectedPlan.goal"
            class="text-sm opacity-70 whitespace-pre-line"
          >
            {{ selectedPlan.goal }}
          </p>
        </div>

        <!-- The sessions to do, or how each exercise went against the plan -->
        <div class="grid grid-cols-2 gap-2" role="tablist">
          <NeoButton
            v-for="option in VIEWS"
            :key="option"
            :variant="view === option ? 'primary' : 'secondary'"
            role="tab"
            :aria-selected="view === option"
            :data-testid="`plan-view-${option}`"
            @click="view = option"
          >
            {{ t(`plan.views.${option}`) }}
          </NeoButton>
        </div>

        <PlanProgress
          v-if="view === 'progress'"
          :sessions="detail?.sessions ?? []"
          :weight-unit="weightUnit"
        />

        <template v-else>
          <!-- Next up -->
          <NeoPanel v-if="nextUp" data-testid="next-up">
            <div class="flex items-center justify-between gap-3 min-h-6">
              <span class="text-xs font-bold text-purple-700 dark:text-purple-300">
                {{ t("plan.nextUp") }}
              </span>
              <NeoBadge v-if="nextUp.status === 'in_progress'" tone="accent">
                {{ t("plan.inProgress") }}
              </NeoBadge>
            </div>
            <h3 class="mt-2 text-2xl font-bold text-black dark:text-white break-words">
              {{ nextUp.label }}
            </h3>
            <!-- Intensity sits with the week and day, so a long name cannot push it around -->
            <div
              v-if="nextUp.intensity || sessionMeta(nextUp)"
              class="mt-1 flex items-center gap-2 flex-wrap text-sm text-black dark:text-white"
              data-testid="session-sub"
            >
              <NeoBadge
                v-if="nextUp.intensity"
                :tone="nextUp.intensity"
                :labels="intensityLabels"
                :shown="t(`exercise.intensity.${nextUp.intensity}`)"
              />
              <span v-if="sessionMeta(nextUp)" class="opacity-70">{{ sessionMeta(nextUp) }}</span>
            </div>
            <p
              v-if="nextUp.notes"
              class="mt-2 text-sm text-black dark:text-white whitespace-pre-line"
            >
              {{ nextUp.notes }}
            </p>

            <PlannedExerciseList
              :exercises="nextUp.exercises"
              :weight-unit="weightUnit"
              class="mt-4"
            />

            <!-- Keyed, so the next session does not open with the skip form -->
            <SessionActions
              :key="nextUp.id"
              :status="nextUp.status"
              :busy="busy"
              class="mt-5"
              @start="start(nextUp.id)"
              @skip="skip(nextUp, $event)"
            />
          </NeoPanel>

          <NeoPanel
            v-else
            class="text-center text-black dark:text-white"
            data-testid="plan-finished"
          >
            <span class="material-icons text-4xl!">emoji_events</span>
            <div class="font-bold mt-2">{{ t("plan.allDone") }}</div>
          </NeoPanel>

          <!-- Coming up -->
          <section v-if="comingUp.length" class="space-y-3">
            <h3 class="text-lg font-bold text-black dark:text-white">
              {{ t("plan.comingUp") }}
            </h3>
            <div
              v-for="session in comingUp"
              :key="session.id"
              class="bg-white border-3 border-nb-border rounded-xl shadow-brutal-sm dark:bg-zinc-700 dark:text-white"
              data-testid="coming-up"
            >
              <button
                type="button"
                class="w-full flex items-center justify-between gap-3 p-4 text-left"
                :aria-expanded="expanded.has(session.id)"
                @click="toggle(session.id)"
              >
                <div class="min-w-0">
                  <div class="font-bold text-black dark:text-white break-words">
                    {{ session.label }}
                  </div>
                  <div class="mt-0.5 flex items-center gap-2 flex-wrap text-xs text-black dark:text-white" data-testid="session-sub">
                    <NeoBadge
                      v-if="session.intensity"
                      :tone="session.intensity"
                      :labels="intensityLabels"
                      :shown="t(`exercise.intensity.${session.intensity}`)"
                    />
                    <span class="opacity-70">{{
                      [
                        sessionMeta(session),
                        t(
                          "plan.exerciseCount",
                          { count: session.exercises.length },
                          session.exercises.length,
                        ),
                      ]
                        .filter(Boolean)
                        .join(", ")
                    }}</span>
                  </div>
                </div>
                <span
                  class="material-icons text-black dark:text-white transition-transform duration-200"
                  :class="{ 'rotate-180': expanded.has(session.id) }"
                >
                  expand_more
                </span>
              </button>
              <div v-if="expanded.has(session.id)" class="px-4 pb-4">
                <p
                  v-if="session.notes"
                  class="mb-3 text-sm text-black dark:text-white whitespace-pre-line"
                >
                  {{ session.notes }}
                </p>
                <PlannedExerciseList
                  :exercises="session.exercises"
                  :weight-unit="weightUnit"
                />
                <SessionActions
                  :status="session.status"
                  :busy="busy"
                  class="mt-4"
                  @start="start(session.id)"
                  @skip="skip(session, $event)"
                />
              </div>
            </div>
          </section>

          <!-- Done, completed and skipped sessions -->
          <section v-if="done.length" class="space-y-3">
            <button
              type="button"
              class="w-full flex justify-between items-center bg-nb-overlay p-4 border-3 border-nb-border rounded-xl shadow-brutal dark:bg-zinc-600"
              :aria-expanded="showDone"
              data-testid="done-toggle"
              @click="showDone = !showDone"
            >
              <span class="text-base font-bold text-black dark:text-white">
                {{ t("plan.done") }}
              </span>
              <span class="flex items-center gap-2">
                <NeoBadge tone="accent">{{ done.length }}</NeoBadge>
                <span
                  class="material-icons text-black dark:text-white transition-transform duration-200"
                  :class="{ 'rotate-180': showDone }"
                >
                  expand_more
                </span>
              </span>
            </button>

            <template v-if="showDone">
              <div
                v-for="session in done"
                :key="session.id"
                class="bg-white border-3 border-nb-border rounded-xl shadow-brutal-sm p-4 dark:bg-zinc-700 dark:text-white"
                :class="{ 'cursor-pointer': session.workoutId }"
                data-testid="done-session"
                @click="openWorkout(session)"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="font-bold text-black dark:text-white">
                      {{ session.label }}
                    </div>
                    <div class="text-xs text-black dark:text-white opacity-70">
                      {{
                        [
                          sessionMeta(session),
                          session.completedAt
                            ? d(new Date(session.completedAt), "short")
                            : "",
                        ]
                          .filter(Boolean)
                          .join(", ")
                      }}
                    </div>
                  </div>

                  <NeoBadge
                    v-if="session.status === 'completed' && session.comparison"
                    :tone="compliance(session).met === compliance(session).total ? 'success' : 'warning'"
                    data-testid="compliance-chip"
                  >
                    {{ t("plan.targetsMet", { ...compliance(session) }) }}
                  </NeoBadge>
                  <NeoBadge v-else-if="session.status === 'skipped'">
                    {{ t("plan.skipped") }}
                  </NeoBadge>
                </div>

                <div
                  v-if="session.status === 'skipped'"
                  class="mt-3 flex items-center justify-between gap-3"
                >
                  <p
                    class="text-sm text-black dark:text-white opacity-80 italic min-w-0"
                  >
                    {{ session.skipReason }}
                  </p>
                  <NeoButton
                    variant="secondary"
                    size="sm"
                    class="shrink-0"
                    :disabled="busy"
                    data-testid="put-back"
                    @click.stop="putBack(session.id)"
                  >
                    <template #icon>
                      <span class="material-icons text-base!">undo</span>
                    </template>
                    {{ t("plan.putBack") }}
                  </NeoButton>
                </div>
              </div>
            </template>
          </section>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useHead } from "@unhead/vue";
import {
  getPlan,
  getPlans,
  getQueue,
  restoreSession,
  skipSession,
} from "@/api/plans";
import { useToast } from "@/composables/useToast";
import { useUnits } from "@/composables/useUnits";
import { usePlanSession } from "@/composables/usePlanSession";
import { complianceOf, doneSessions, type Compliance } from "@/utils/plan";
import NeoHeader from "@/components/NeoHeader.vue";
import NeoPanel from "@/components/NeoPanel.vue";
import NeoButton from "@/components/NeoButton.vue";
import McpLogo from "@/components/McpLogo.vue";
import ConnectAssistantSheet from "@/components/ConnectAssistantSheet.vue";
import PlannedExerciseList from "@/components/PlannedExerciseList.vue";
import SessionActions from "@/components/SessionActions.vue";
import SelectButton from "@/volt/SelectButton.vue";
import type {
  Id,
  Intensity,
  Plan,
  PlannedSession,
  QueueEntry,
} from "@/types/domain";
import DumbbellLoader from "@/components/DumbbellLoader.vue";
import NeoBadge from "@/components/NeoBadge.vue";
import PlanProgress from "@/components/PlanProgress.vue";

const INTENSITIES: Intensity[] = ["heavy", "light"];
const VIEWS = ["sessions", "progress"] as const;

const router = useRouter();
const { t, d } = useI18n();

// The sheet on connecting an assistant
const connectOpen = ref(false);
const { showError, showUndo } = useToast();
const { weightUnit } = useUnits();
const { start, starting } = usePlanSession();

useHead({
  title: () => t("plan.title"),
});

const loading = ref(true);
const plans = ref<Plan[]>([]);
const queue = ref<QueueEntry[]>([]);
const selectedPlanId = ref<Id | null>(null);
// The selected plan with each done session's comparison
const detail = ref<Plan | null>(null);
const expanded = ref(new Set<Id>());
const showDone = ref(false);
const view = ref<(typeof VIEWS)[number]>("sessions");
const updating = ref(false);

const busy = computed(() => updating.value || starting.value !== null);

const planOptions = computed(() =>
  plans.value.map((plan) => ({ label: plan.name, value: plan.id })),
);

const selectedPlan = computed(() =>
  plans.value.find((plan) => plan.id === selectedPlanId.value),
);

/** The selected plan's sessions still to do, in order */
const planQueue = computed(() =>
  queue.value
    .filter((entry) => entry.session.planId === selectedPlanId.value)
    .map((entry) => entry.session),
);

const nextUp = computed(() => planQueue.value[0]);
const comingUp = computed(() => planQueue.value.slice(1));

const done = computed(() =>
  doneSessions(detail.value?.sessions ?? selectedPlan.value?.sessions ?? []),
);

/**
 * Load the active plans and the queue, keeping the picked plan when it is
 * still active
 */
async function load() {
  try {
    const [activePlans, entries] = await Promise.all([
      getPlans("active"),
      getQueue(),
    ]);
    plans.value = activePlans;
    queue.value = entries;
    if (!activePlans.some((plan) => plan.id === selectedPlanId.value)) {
      selectedPlanId.value =
        entries[0]?.session.planId ?? activePlans[0]?.id ?? null;
    }
    await loadDetail();
  } catch (error) {
    console.error("Error loading plans:", error);
    showError(t("plan.loadError"));
  } finally {
    loading.value = false;
  }
}

/**
 * Load the selected plan with how its done sessions went
 */
async function loadDetail() {
  const id = selectedPlanId.value;
  if (!id) {
    detail.value = null;
    return;
  }
  try {
    const plan = await getPlan(id, true);
    // The picker may have moved on while this loaded
    if (selectedPlanId.value === id) detail.value = plan ?? null;
  } catch (error) {
    console.error("Error loading plan:", error);
  }
}

/**
 * "Week 3, day A", or empty when the plan does not number its sessions
 */
function sessionMeta(session: PlannedSession): string {
  if (session.week !== null && session.day) {
    return t("plan.weekDay", { week: session.week, day: session.day });
  }
  if (session.week !== null) return t("plan.week", { week: session.week });
  return session.day ? t("plan.day", { day: session.day }) : "";
}

/** Both intensity labels, so the badge keeps one width in either language */
const intensityLabels = computed(() =>
  INTENSITIES.map((intensity) => t(`exercise.intensity.${intensity}`)),
);

function compliance(session: PlannedSession): Compliance {
  return session.comparison
    ? complianceOf(session.comparison)
    : { met: 0, total: 0 };
}

function toggle(id: Id) {
  if (expanded.value.has(id)) {
    expanded.value.delete(id);
  } else {
    expanded.value.add(id);
  }
}

async function skip(session: PlannedSession, reason: string) {
  updating.value = true;
  try {
    await skipSession(session.id, reason);
    await load();
    // The next session takes its place, so say what happened
    showUndo(t("plan.skippedSession", { label: session.label }), () => putBack(session.id));
  } catch (error) {
    console.error("Error skipping session:", error);
    showError(t("plan.skipError"));
  } finally {
    updating.value = false;
  }
}

async function putBack(id: Id) {
  updating.value = true;
  try {
    await restoreSession(id);
    await load();
  } catch (error) {
    console.error("Error putting session back:", error);
    showError(t("plan.putBackError"));
  } finally {
    updating.value = false;
  }
}

function openWorkout(session: PlannedSession) {
  if (session.workoutId) {
    router.push({ name: "workout-edit", params: { id: session.workoutId } });
  }
}

onMounted(load);
</script>
