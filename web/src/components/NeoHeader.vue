<template>
  <!--
    Sticks to the top while the document scrolls under it. Its height is kept
    in --header-height, for what sticks right below it. The bar is one height
    in every view: its content is a fixed 44px below the safe area, buttons
    in it use NeoButton's header size, and the title stays on one line. Its
    16px sides match the views' gutter, so its buttons line up with them.
  -->
  <header
    ref="header"
    class="sticky top-0 z-30 dark:bg-header dark:text-white bg-white border-b-4 border-black flex gap-8 items-center justify-between py-2 px-4 safe-area-top-header box-content! h-11"
    data-testid="app-header"
  >
    <!-- Left Section -->
    <div class="flex flex-1 gap-3 items-center justify-start">
      <slot name="left" />
    </div>

    <!-- Middle Section -->
    <div class="neo-header-title flex-1 min-w-0 flex items-center justify-center">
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

<style scoped>
.neo-header-title :slotted(h1),
.neo-header-title h1 {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
