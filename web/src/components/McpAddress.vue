<template>
  <div class="flex flex-col gap-1">
    <label :for="id" class="text-xs font-semibold text-black dark:text-white opacity-70">
      {{ t("assistant.address") }}
    </label>
    <div class="flex gap-2">
      <input
        :id="id"
        ref="field"
        :value="url"
        readonly
        class="flex-1 min-w-0 bg-white border-2 border-nb-border rounded-md px-2 py-1.5 text-sm font-mono text-black dark:bg-black dark:text-white focus:outline-none"
        data-testid="mcp-url"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <NeoButton
        :variant="copied ? 'success' : 'primary'"
        size="sm"
        class="shrink-0"
        :disabled="!url"
        data-testid="mcp-copy"
        @click="copy"
      >
        <template #icon>
          <span class="material-icons text-base!">{{ copied ? "check" : "content_copy" }}</span>
        </template>
        {{ copied ? t("assistant.copied") : t("assistant.copy") }}
      </NeoButton>
    </div>
    <span class="sr-only" aria-live="polite">{{ copied ? t("assistant.copied") : "" }}</span>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, useId } from "vue";
import { useI18n } from "vue-i18n";
import NeoButton from "@/components/NeoButton.vue";
import { getMcpUrl } from "@/api/oauth";

const { t } = useI18n();
const id = useId();
const url = ref("");
const copied = ref(false);
const field = ref<HTMLInputElement | null>(null);
let reset: ReturnType<typeof setTimeout> | null = null;

onMounted(async () => {
  try {
    url.value = await getMcpUrl();
  } catch (error) {
    console.error("Could not load the MCP address:", error);
  }
});

onUnmounted(() => {
  if (reset) clearTimeout(reset);
});

/** Copies the address, falling back to selecting it for the user to copy */
async function copy() {
  try {
    await navigator.clipboard.writeText(url.value);
  } catch {
    field.value?.select();
    document.execCommand?.("copy");
  }
  copied.value = true;
  if (reset) clearTimeout(reset);
  reset = setTimeout(() => {
    copied.value = false;
  }, 2000);
}
</script>
