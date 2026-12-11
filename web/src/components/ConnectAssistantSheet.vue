<template>
  <BottomSheet :title="t('assistant.title')" @close="emit('close')">
    <div class="flex flex-col gap-4 text-black dark:text-white" data-testid="connect-assistant">
      <p class="text-sm">{{ t("assistant.what") }}</p>
      <McpAddress />
      <ol class="list-decimal pl-5 flex flex-col gap-1 text-sm">
        <li>{{ t("assistant.step1") }}</li>
        <li>{{ t("assistant.step2") }}</li>
      </ol>
      <router-link
        :to="{ name: 'settings', hash: '#connected-apps' }"
        class="text-sm font-semibold text-purple-700 dark:text-purple-300 underline"
        data-testid="connected-apps-link"
        @click="emit('close')"
      >
        {{ t("assistant.manage") }}
      </router-link>
    </div>
  </BottomSheet>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import BottomSheet from "@/components/BottomSheet.vue";
import McpAddress from "@/components/McpAddress.vue";

const emit = defineEmits<{ (e: "close"): void }>();
const { t } = useI18n();
</script>
