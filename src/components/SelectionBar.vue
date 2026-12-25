<script setup lang="ts">
import { t } from '@/i18n'
import Icon from './Icon.vue'
import type { SheetAction } from './overlays'

// What can be done with the ticked rows, stuck to the bottom of the list they're in
const props = defineProps<{ count: number; actions: SheetAction[] }>()
const emit = defineEmits<{ clear: [] }>()
</script>

<template>
  <div
    v-if="props.count"
    role="group"
    :aria-label="t('select.selection')"
    class="sticky bottom-0 z-20 border-t border-neutral-700 bg-neutral-800 px-2 pb-2 shadow-xl"
  >
    <div class="flex items-center">
      <p role="status" class="flex-1 pl-3 text-sm font-semibold">{{ t('count.selected', { count: props.count }) }}</p>
      <button
        type="button"
        class="grid size-11 place-items-center rounded-full text-neutral-300 active:bg-neutral-700"
        :aria-label="t('select.clear')"
        @click="emit('clear')"
      >
        <Icon name="close" class="size-5" />
      </button>
    </div>
    <ul class="flex">
      <li v-for="a in props.actions" :key="a.label" class="min-w-0 flex-1">
        <button
          type="button"
          class="flex min-h-13 w-full flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-xs leading-tight font-medium active:bg-neutral-700"
          :class="a.danger ? 'text-red-400' : 'text-neutral-100'"
          @click="a.run()"
        >
          <Icon v-if="a.icon" :name="a.icon" class="size-6" />
          {{ a.label }}
        </button>
      </li>
    </ul>
  </div>
</template>
