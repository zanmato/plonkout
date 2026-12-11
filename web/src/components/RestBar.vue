<template>
  <div
    v-if="rest.active.value"
    class="border-t-3 border-nb-border bg-white dark:bg-zinc-900 text-black dark:text-white"
    data-testid="rest-bar"
  >
    <div class="relative h-1.5 bg-nb-overlay dark:bg-zinc-700">
      <div
        class="absolute inset-y-0 left-0 bg-purple-500 transition-[width] duration-200"
        :style="{ width: `${Math.round(rest.progress.value * 100)}%` }"
      />
    </div>
    <div class="flex items-center gap-2 px-3 py-2">
      <button
        type="button"
        class="flex-1 min-w-0 flex items-center gap-2 text-left"
        :aria-label="t('rest.open')"
        data-testid="rest-open"
        @click="sheetOpen = true"
      >
        <span class="material-icons text-xl">timer</span>
        <span class="text-sm font-semibold opacity-70">{{ t("rest.title") }}</span>
        <span class="text-xl font-bold tabular-nums" data-testid="rest-remaining">{{ formatRest(rest.remaining.value) }}</span>
        <span v-if="rest.state.exercise" class="text-xs font-semibold opacity-70 truncate">{{ rest.state.exercise }}</span>
      </button>
      <button type="button" :class="chip" data-testid="rest-minus" @click="rest.adjust(-15)">−15</button>
      <button type="button" :class="chip" data-testid="rest-plus" @click="rest.adjust(15)">+15</button>
      <button type="button" :class="[chip, 'bg-purple-300!']" data-testid="rest-skip" @click="rest.skip()">
        {{ t("rest.skip") }}
      </button>
    </div>
    <RestSheet v-if="sheetOpen" @close="sheetOpen = false" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import RestSheet from "@/components/RestSheet.vue";
import { formatRest, useRestTimer } from "@/composables/useRestTimer";

const { t } = useI18n();
const rest = useRestTimer();
const sheetOpen = ref(false);

// The sheet goes with the rest it shows
watch(rest.active, (active) => {
  if (!active) sheetOpen.value = false;
});

const chip =
  "shrink-0 min-w-11 h-9 px-2 bg-nb-overlay text-black border-2 border-nb-border rounded-md text-sm font-bold shadow-brutal-sm active:shadow-none active:translate-x-0.5 active:translate-y-0.5";
</script>
