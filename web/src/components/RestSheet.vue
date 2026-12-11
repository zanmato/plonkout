<template>
  <BottomSheet :title="t('rest.title')" @close="emit('close')">
    <div class="flex flex-col items-center gap-4 text-black dark:text-white" data-testid="rest-sheet">
      <div class="relative w-52 h-52">
        <svg viewBox="0 0 200 200" class="w-full h-full -rotate-90" aria-hidden="true">
          <circle cx="100" cy="100" r="92" fill="none" stroke-width="12" class="stroke-nb-overlay dark:stroke-zinc-700" />
          <circle
            cx="100"
            cy="100"
            r="92"
            fill="none"
            stroke-width="12"
            stroke-linecap="round"
            class="stroke-purple-500 transition-[stroke-dashoffset] duration-200"
            :stroke-dasharray="CIRCUMFERENCE"
            :stroke-dashoffset="CIRCUMFERENCE * rest.progress.value"
          />
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center">
          <span class="text-5xl font-bold tabular-nums" data-testid="rest-sheet-remaining">{{ formatRest(rest.remaining.value) }}</span>
          <span class="text-sm font-semibold opacity-70">{{ t("rest.of", { total: formatRest(rest.state.total) }) }}</span>
        </div>
      </div>

      <div class="flex gap-3">
        <NeoButton variant="secondary" @click="rest.adjust(-15)">−15s</NeoButton>
        <NeoButton variant="secondary" @click="rest.adjust(15)">+15s</NeoButton>
        <NeoButton variant="primary" data-testid="rest-sheet-skip" @click="rest.skip()">{{ t("rest.skip") }}</NeoButton>
      </div>

      <p v-if="rest.state.next" class="w-full text-sm font-semibold" data-testid="rest-next">
        <span class="opacity-70">{{ t("rest.next") }}</span> {{ rest.state.next }}
      </p>

      <div v-if="rest.state.exercise" class="w-full">
        <h4 class="text-base font-bold mb-2">{{ t("rest.forExercise", { exercise: rest.state.exercise }) }}</h4>
        <div class="flex gap-2 flex-wrap">
          <button
            v-for="seconds in REST_PRESETS"
            :key="seconds"
            type="button"
            :class="[
              'h-10 px-3 border-2 border-nb-border rounded-md text-sm font-bold shadow-brutal-sm text-black',
              seconds === rest.restFor(rest.state.exercise) ? 'bg-purple-400' : 'bg-nb-overlay',
            ]"
            :data-testid="`rest-preset-${seconds}`"
            @click="rest.setExerciseRest(seconds)"
          >
            {{ formatRest(seconds) }}
          </button>
        </div>
        <p class="mt-2 text-xs opacity-70">{{ t("rest.presetHint") }}</p>
      </div>

      <div class="w-full flex flex-col gap-3">
        <label class="flex items-center justify-between gap-3 text-sm font-semibold">
          {{ t("rest.autoStart") }}
          <input
            type="checkbox"
            class="w-6 h-6 accent-purple-500"
            :checked="rest.settings.autoStart"
            @change="rest.setAutoStart(($event.target as HTMLInputElement).checked)"
          />
        </label>
        <label class="flex items-center justify-between gap-3 text-sm font-semibold">
          {{ t("rest.notify") }}
          <input
            type="checkbox"
            class="w-6 h-6 accent-purple-500"
            data-testid="rest-notify"
            :checked="rest.settings.notify"
            @change="rest.setNotify(($event.target as HTMLInputElement).checked)"
          />
        </label>
        <p class="text-xs opacity-70 text-black dark:text-white" data-testid="rest-notify-hint">{{ t("rest.notifyHint") }}</p>
      </div>
    </div>
  </BottomSheet>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import BottomSheet from "@/components/BottomSheet.vue";
import NeoButton from "@/components/NeoButton.vue";
import { REST_PRESETS, formatRest, useRestTimer } from "@/composables/useRestTimer";

const emit = defineEmits<{ (e: "close"): void }>();
const { t } = useI18n();
const rest = useRestTimer();

const CIRCUMFERENCE = 2 * Math.PI * 92;
</script>
