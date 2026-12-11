<template>
  <div
    role="status"
    :aria-label="text"
    class="inline-flex"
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

const props = withDefaults(defineProps<{ size?: number; label?: string }>(), {
  size: 120,
  label: undefined,
});

const { t } = useI18n();
const text = computed(() => props.label ?? t("common.loading"));

/*
  A dumbbell on a dot grid, laid out flat and turned 45 degrees like the app
  icon, worked out once from the design's reference. Each dot is its x and y,
  then how high it sits, 0 at the bottom plate and 1 at the top.
*/
const VIEW_BOX = "-71.64 -71.64 143.28 143.28";
const DOTS: readonly (readonly [number, number, number])[] = [
  [-42.43, -56.57, 0.944], [-49.5, -49.5, 0.889], [-56.57, -42.43, 0.833],
  [-21.21, -63.64, 1], [-28.28, -56.57, 0.944], [-35.36, -49.5, 0.889], [-42.43, -42.43, 0.833],
  [-49.5, -35.36, 0.778], [-56.57, -28.28, 0.722], [-63.64, -21.21, 0.667],
  [-14.14, -56.57, 0.944], [-21.21, -49.5, 0.889], [-28.28, -42.43, 0.833], [-35.36, -35.36, 0.778],
  [-42.43, -28.28, 0.722], [-49.5, -21.21, 0.667], [-56.57, -14.14, 0.611],
  [-28.28, -28.28, 0.722], [-21.21, -21.21, 0.667], [-14.14, -14.14, 0.611], [-7.07, -7.07, 0.556],
  [0, 0, 0.5], [7.07, 7.07, 0.444], [14.14, 14.14, 0.389], [21.21, 21.21, 0.333], [28.28, 28.28, 0.278],
  [56.57, 14.14, 0.389], [49.5, 21.21, 0.333], [42.43, 28.28, 0.278], [35.36, 35.36, 0.222],
  [28.28, 42.43, 0.167], [21.21, 49.5, 0.111], [14.14, 56.57, 0.056],
  [63.64, 21.21, 0.333], [56.57, 28.28, 0.278], [49.5, 35.36, 0.222], [42.43, 42.43, 0.167],
  [35.36, 49.5, 0.111], [28.28, 56.57, 0.056], [21.21, 63.64, 0],
  [56.57, 42.43, 0.167], [49.5, 49.5, 0.111], [42.43, 56.57, 0.056],
];
/** x, y, width and height of each column, laid out flat, 2 wider than the dots all round */
const RECTS: readonly (readonly [number, number, number, number])[] = [
  [-77, -17, 14, 34], [-67, -37, 14, 74], [-57, -37, 14, 74], [-47, -7, 94, 14],
  [43, -37, 14, 74], [53, -37, 14, 74], [63, -17, 14, 34],
];
</script>

<style scoped>
@property --pos {
  syntax: "<number>";
  inherits: true;
  initial-value: 0;
}

@keyframes sweep {
  from {
    --pos: -0.2;
  }
  to {
    --pos: 1.2;
  }
}

/* A purple band sweeps from the bottom plate to the top plate and back */
.pk-loader {
  --dim: #8b5cf6;
  --lit: #f3e8ff;
  overflow: visible;
  animation: sweep 1.4s ease-in-out infinite alternate;
}

/* Black in both themes */
.pk-loader .fill {
  fill: #000;
}

.pk-loader circle {
  /*
    How close the sweep is to this dot, 0 far, 1 on it. The distance is
    max(a - b, b - a) rather than abs(), which the browsers the build
    targets do not all have.
  */
  --k: max(0, 1 - max(var(--pos) - var(--y), var(--y) - var(--pos)) * 4);
  fill: color-mix(in oklab, var(--lit) calc(var(--k) * 100%), var(--dim));
  opacity: calc(0.45 + 0.55 * var(--k));
  transform-box: fill-box;
  transform-origin: center;
  transform: scale(calc(0.8 + 0.3 * var(--k)));
}

@media (prefers-reduced-motion: reduce) {
  .pk-loader {
    animation: none;
    --pos: 2;
  }

  .pk-loader circle {
    animation: fade 1.6s ease-in-out infinite alternate;
  }

  @keyframes fade {
    from {
      opacity: 0.4;
    }
    to {
      opacity: 1;
    }
  }
}
</style>
