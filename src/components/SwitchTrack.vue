<script setup lang="ts">
// The picture of a switch; the button around it carries the role and state
const props = defineProps<{ on: boolean }>()
</script>

<template>
  <span class="relative h-7 w-12 shrink-0 rounded-full transition-colors" :class="props.on ? 'bg-accent' : 'bg-neutral-700'" aria-hidden="true">
    <span
      class="absolute top-1 left-1 size-5 rounded-full transition-transform motion-reduce:transition-none"
      :class="props.on ? 'translate-x-5 bg-white' : 'bg-neutral-50'"
    />
  </span>
</template>
