<script setup lang="ts">
import { t } from '@/i18n'
import { chooseLibraryView, libraryViewId, libraryViewName, libraryViews } from '@/lms/libraryView'
import Icon from '../Icon.vue'
import { actionSheet } from '../overlays'

function open() {
  actionSheet.value = {
    title: t('views.title'),
    subtitle: t('views.hint'),
    actions: [
      { label: t('views.all'), selected: !libraryViewId.value, run: () => chooseLibraryView(null) },
      ...libraryViews.value.map((v) => ({ label: v.name, selected: v.id === libraryViewId.value, run: () => chooseLibraryView(v.id) })),
    ],
  }
}
</script>

<template>
  <!-- Shown on every screen it narrows, so a missing album is never a mystery -->
  <button
    v-if="libraryViews.length"
    type="button"
    class="flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium active:bg-neutral-800"
    :class="libraryViewId ? 'text-accent' : 'text-neutral-300'"
    @click="open"
  >
    <Icon name="person" class="size-5 shrink-0" />
    <span class="sr-only">{{ t('views.title') }}: </span>
    <span class="truncate">{{ libraryViewName ?? t('views.all') }}</span>
    <Icon name="expandMore" class="size-4 shrink-0" />
  </button>
</template>
