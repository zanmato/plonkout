<template>
  <BottomSheet :title="t('setType.title', { set: setNumber })" @close="emit('close')">
    <div class="flex flex-col gap-3" data-testid="set-type-sheet">
      <button
        v-for="type in SET_TYPES"
        :key="type"
        type="button"
        :class="[
          'flex items-center gap-3 p-3 text-left border-2 border-nb-border rounded-lg shadow-brutal-sm bg-white dark:bg-zinc-800 text-black dark:text-white',
          type === current ? 'ring-3 ring-purple-500' : '',
        ]"
        :data-testid="`set-type-${type}`"
        @click="emit('pick', type)"
      >
        <span
          :class="[
            'w-9 h-9 shrink-0 border-2 border-nb-border rounded-full flex items-center justify-center text-sm font-bold',
            SET_TYPE_CLASS[type],
          ]"
        >
          {{ SET_TYPE_LETTER[type] || number }}
        </span>
        <span class="min-w-0">
          <span class="block font-bold">{{ t(`setType.${type}.name`) }}</span>
          <span class="block text-xs opacity-70">{{ t(`setType.${type}.hint`) }}</span>
        </span>
      </button>
      <p class="text-xs text-black dark:text-white opacity-70">{{ t("setType.tapHint") }}</p>
    </div>
  </BottomSheet>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import BottomSheet from "@/components/BottomSheet.vue";
import { SET_TYPES, SET_TYPE_CLASS, SET_TYPE_LETTER } from "@/utils/sets";
import type { SetType } from "@/types/domain";

const props = defineProps<{
  current: SetType;
  /** The set's badge, e.g. 3 or 2R */
  setNumber: string;
}>();
const emit = defineEmits<{ (e: "close"): void; (e: "pick", type: SetType): void }>();
const { t } = useI18n();

// A working set's badge shows its number
const number = computed(() => props.setNumber.replace(/^[WFD]/, "") || "1");
</script>
