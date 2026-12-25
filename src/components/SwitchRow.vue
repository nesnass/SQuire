<script setup lang="ts">
import SwitchTrack from './SwitchTrack.vue'

const props = defineProps<{ label: string; hint?: string }>()
const on = defineModel<boolean>({ required: true })
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="on"
    class="flex min-h-14 w-full items-center gap-3 px-5 py-2 text-left active:bg-neutral-800"
    @click="on = !on"
  >
    <span class="flex-1">
      <span class="block font-medium">{{ props.label }}</span>
      <span v-if="props.hint" class="block text-sm text-neutral-400">{{ props.hint }}</span>
    </span>
    <SwitchTrack :on="on" />
  </button>
</template>
