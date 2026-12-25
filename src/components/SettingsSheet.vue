<script setup lang="ts">
import { chooseLanguage, chosenLanguage, languageName, languages, serverLanguage, t } from '@/i18n'
import { themeChoice } from '@/theme'
import { hasKeyboard, mediaKeysOn, shortcutsOn } from '@/settings'
import BottomSheet from './BottomSheet.vue'
import SwitchRow from './SwitchRow.vue'

const emit = defineEmits<{ close: [] }>()

const keyboard = hasKeyboard()
const names = languages.map((code) => ({ code, name: languageName(code) })).sort((a, b) => a.name.localeCompare(b.name))

function onLanguage(event: Event) {
  chooseLanguage((event.target as HTMLSelectElement).value || null)
}
</script>

<template>
  <BottomSheet :label="t('settings.title')" @close="emit('close')">
    <template #header="{ close }">
      <div class="mx-auto flex w-full max-w-lg items-center justify-between gap-2 pt-3 pr-3 pb-2 pl-5">
        <h2 class="text-lg font-semibold">{{ t('settings.title') }}</h2>
        <button
          type="button"
          class="min-h-11 rounded-full px-4 text-sm font-semibold text-accent active:bg-neutral-800"
          @click="close()"
        >
          {{ t('common.done') }}
        </button>
      </div>
    </template>
    <div class="mx-auto w-full max-w-lg pb-4">
      <label class="flex min-h-14 items-center gap-4 px-5">
        <span class="font-medium">{{ t('settings.theme') }}</span>
        <select
          v-model="themeChoice"
          class="ml-auto min-h-11 min-w-0 rounded-xl bg-neutral-800 px-3 text-base outline-none focus:ring-2 focus:ring-accent"
        >
          <option value="dark">{{ t('settings.themeDark') }}</option>
          <option value="paper">{{ t('settings.themePaper') }}</option>
          <option value="auto">{{ t('settings.themeAuto') }}</option>
        </select>
      </label>
      <label class="flex min-h-14 items-center gap-4 px-5">
        <span class="font-medium">{{ t('settings.language') }}</span>
        <select
          class="ml-auto min-h-11 min-w-0 rounded-xl bg-neutral-800 px-3 text-base outline-none focus:ring-2 focus:ring-accent"
          :value="chosenLanguage() ?? ''"
          @change="onLanguage"
        >
          <option value="">{{ t('settings.languageServer', { language: languageName(serverLanguage()) }) }}</option>
          <option v-for="l in names" :key="l.code" :value="l.code" :lang="l.code">{{ l.name }}</option>
        </select>
      </label>
      <template v-if="keyboard">
        <SwitchRow v-model="shortcutsOn" :label="t('settings.shortcuts')" :hint="t('settings.shortcutsHint')" />
        <SwitchRow v-model="mediaKeysOn" :label="t('settings.mediaKeys')" :hint="t('settings.mediaKeysHint')" />
      </template>
    </div>
  </BottomSheet>
</template>
