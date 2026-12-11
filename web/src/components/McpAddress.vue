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
    <p v-if="manual" class="text-xs font-semibold text-black dark:text-white" role="status" data-testid="mcp-copy-hint">
      {{ t("assistant.copyHint") }}
    </p>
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
// Copying was not allowed or did not answer, so the address is selected instead
const manual = ref(false);
/** How long the clipboard gets before the address is selected instead */
const CLIPBOARD_WAIT_MS = 1000;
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

/** Writes to the clipboard, false when it is refused or does not answer in time */
async function writeClipboard(text: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), CLIPBOARD_WAIT_MS);
  });
  try {
    return await Promise.race([navigator.clipboard.writeText(text).then(() => true), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Copies the address, falling back to selecting it for the user to copy */
async function copy() {
  manual.value = false;
  let ok = await writeClipboard(url.value);
  if (!ok) {
    field.value?.focus();
    field.value?.select();
    try {
      ok = document.execCommand?.("copy") === true;
    } catch {
      ok = false;
    }
  }
  if (!ok) {
    manual.value = true;
    return;
  }
  copied.value = true;
  if (reset) clearTimeout(reset);
  reset = setTimeout(() => {
    copied.value = false;
  }, 2000);
}
</script>
