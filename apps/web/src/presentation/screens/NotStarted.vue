<script setup lang="ts">
import { CircleAlert, LoaderCircle, RotateCw } from '@lucide/vue';
import { ref } from 'vue';
import UiButton from '../components/ui/UiButton.vue';
import { useI18n } from '../i18n';
import { useIconStyle } from '../iconStyle';
import type { Page } from '../services';

/**
 * In the app's place where its start failed with nothing drawn (`startApp`), as where no language could be fetched. It is a root of its
 * own and takes only `page`, as anything else may be what failed; its words are in English, which comes with the app, unless the start
 * got as far as showing the player's language. A browser may keep a failed download as failed for as long as the page is open, so
 * another try is the page loaded again, once the site answers. A try that fails mounts the alert anew, so that it is seen and heard
 * again; the button keeps the focus all along.
 */
const { page } = defineProps<{ page: Page }>();
useIconStyle();
const { t } = useI18n();
const isAsking = ref(false);
/** The tries that failed since. */
const failedTries = ref(0);
async function again(): Promise<void> {
  if (isAsking.value) return;
  isAsking.value = true;
  if (await page.reloadIfReachable()) return;
  isAsking.value = false;
  failedTries.value++;
}
</script>

<template>
  <div class="screen">
    <main class="flex min-h-0 flex-1 flex-col items-center overflow-y-auto p-4">
      <div class="tray piece m-auto flex w-full max-w-md flex-col items-center gap-4 rounded-card p-6 text-center">
        <div class="shrink-0">
          <p v-if="isAsking" class="animate-late" role="status">
            <LoaderCircle :size="32" class="animate-spin" aria-hidden="true" />
            <span class="sr-only">{{ t('common.gameComing') }}</span>
          </p>
          <CircleAlert v-else :size="32" aria-hidden="true" />
        </div>
        <p :key="failedTries" :class="{ 'animate-pop': failedTries > 0 }" class="text-title text-balance font-black tracking-tight" role="alert">
          {{ t('common.notStarted') }}
        </p>
        <UiButton :icon="RotateCw" :busy="isAsking" @click="again">{{ t('common.tryAgain') }}</UiButton>
      </div>
    </main>
  </div>
</template>
