<script setup lang="ts">
import { t } from '@/i18n'
import BottomSheet from './BottomSheet.vue'

const emit = defineEmits<{ close: [] }>()

const shift = t('shortcuts.shift')
const rows: { keys: string[]; label: string }[] = [
  { keys: [t('shortcuts.space')], label: t('shortcuts.playPause') },
  { keys: [`${shift} ←`, `${shift} →`], label: t('shortcuts.skip') },
  { keys: [`${shift} ↓`, `${shift} ↑`], label: t('shortcuts.volume') },
  { keys: ['/'], label: t('shortcuts.search') },
  { keys: ['Q'], label: t('shortcuts.queue') },
  { keys: ['F'], label: t('shortcuts.cover') },
  { keys: ['?'], label: t('shortcuts.help') },
]
</script>

<template>
  <BottomSheet :label="t('shortcuts.title')" @close="emit('close')">
    <div class="mx-auto w-full max-w-md px-5 pt-3 pb-6">
      <h2 class="text-lg font-semibold">{{ t('shortcuts.title') }}</h2>
      <dl class="mt-2 divide-y divide-neutral-800">
        <div v-for="r in rows" :key="r.label" class="flex min-h-12 items-center justify-between gap-4">
          <dt>{{ r.label }}</dt>
          <dd class="flex gap-2">
            <kbd v-for="k in r.keys" :key="k" class="rounded-md bg-neutral-800 px-2 py-1 font-sans text-sm text-neutral-200">{{ k }}</kbd>
          </dd>
        </div>
      </dl>
    </div>
  </BottomSheet>
</template>
