<template>
  <div
    role="status"
    class="inline-flex pk-loader-delayed"
    data-testid="dumbbell-loader"
  >
    <svg
      class="pk-loader"
      :viewBox="VIEW_BOX"
      :width="size"
      :height="size"
      aria-hidden="true"
    >
      <!-- The body, one rect per column of dots, turned with them -->
      <g transform="rotate(45)">
        <g class="fill">
          <rect
            v-for="([x, y, w, h], i) in RECTS"
            :key="`r${i}`"
            :x="x"
            :y="y"
            :width="w"
            :height="h"
            rx="2"
          />
        </g>
      </g>
      <circle
        v-for="([cx, cy, y], i) in DOTS"
        :key="i"
        :cx="cx"
        :cy="cy"
        r="4.3"
        :style="{ '--y': y }"
      />
    </svg>
    <span class="sr-only">{{ text }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { DOTS, RECTS, VIEW_BOX } from "@/utils/dumbbellShape";
import "@/assets/css/loader.css";

const props = withDefaults(defineProps<{ size?: number; label?: string }>(), {
  size: 120,
  label: undefined,
});

const { t } = useI18n();
const text = computed(() => props.label ?? t("common.loading"));
</script>
