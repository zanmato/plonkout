<template>
  <!--
    Sticks to the top while the document scrolls under it. Its height is kept
    in --header-height, for what sticks right below it.
  -->
  <header
    ref="header"
    class="sticky top-0 z-30 dark:bg-header dark:text-white bg-white border-b-4 border-black flex gap-8 items-center justify-between p-2 safe-area-top-header min-h-16"
  >
    <!-- Left Section -->
    <div class="flex flex-1 gap-3 items-center justify-start">
      <slot name="left" />
    </div>

    <!-- Middle Section -->
    <div class="flex-1 flex items-center justify-center">
      <slot name="middle">
        <h1>{{ title }}</h1>
      </slot>
    </div>

    <!-- Right Section -->
    <div class="flex flex-1 gap-3 items-center justify-end">
      <slot name="right" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef } from "vue";

withDefaults(defineProps<{ title?: string }>(), {
  title: "",
});

const header = useTemplateRef<HTMLElement>("header");
const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(follow);
function follow() {
  if (header.value) document.documentElement.style.setProperty("--header-height", `${header.value.offsetHeight}px`);
}
onMounted(() => {
  follow();
  if (header.value) observer?.observe(header.value);
});
onUnmounted(() => observer?.disconnect());
</script>
