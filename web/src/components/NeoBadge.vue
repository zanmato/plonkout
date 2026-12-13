<template>
  <!--
    A flat label for state, never tapped. Buttons and chips carry the hard
    shadow, badges do not, so the shadow always means "you can press this".
    With `labels`, every label of the kind sits in one grid cell and all but
    the shown one are hidden, so the badge is as wide as the widest of them
    in the current language and the text after it lines up across rows.
  -->
  <span
    :class="[
      'shrink-0 items-center justify-center border-2 border-nb-border rounded-full px-2 py-0.5 text-xs font-bold text-black whitespace-nowrap',
      labels ? 'inline-grid' : 'inline-flex',
      TONES[tone],
    ]"
  >
    <template v-if="labels">
      <span
        v-for="option in labels"
        :key="option"
        :class="['col-start-1 row-start-1 text-center', option === shown ? '' : 'invisible']"
        :aria-hidden="option === shown ? undefined : 'true'"
      >{{ option }}</span>
    </template>
    <slot v-else />
  </span>
</template>

<script setup lang="ts">
export type BadgeTone = "neutral" | "accent" | "heavy" | "light" | "success" | "warning";

withDefaults(defineProps<{
  tone?: BadgeTone;
  /** Every label this badge can show, for a width that does not change */
  labels?: string[];
  /** The label shown, one of labels */
  shown?: string;
}>(), { tone: "neutral", labels: undefined, shown: undefined });

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-nb-overlay",
  accent: "bg-purple-300",
  heavy: "bg-red-400",
  light: "bg-sky-300",
  success: "bg-green-400",
  warning: "bg-amber-300",
};
</script>
