<script setup lang="ts">
import { computed } from 'vue'
import { nextRating, STARS } from '@/lms/ratings'
import useRatingsStore from '@/store/useRatingsStore'
import Icon, { type IconName } from './Icon.vue'
import { showToast } from './overlays'

const props = defineProps<{ playerId: string; trackId: number; percent: number | string | undefined }>()
const { getters, actions } = useRatingsStore()

const stars = computed(() => getters.starsOf(props.trackId, props.percent))
const summary = computed(() => (stars.value ? `Rated ${stars.value} of ${STARS} stars` : 'Not rated'))

function icon(n: number): IconName {
  if (stars.value >= n) return 'star'
  return stars.value >= n - 0.5 ? 'starHalf' : 'starOutline'
}

async function rate(n: number) {
  try {
    await actions.rate(props.playerId, props.trackId, nextRating(stars.value, n))
  } catch {
    showToast("Couldn't save the rating")
  }
}
</script>

<template>
  <div role="group" :aria-label="summary" class="-mx-2.5 flex">
    <button
      v-for="n in STARS"
      :key="n"
      type="button"
      class="grid size-11 place-items-center rounded-full active:bg-white/10"
      :class="stars >= n - 0.5 ? 'text-accent' : 'text-neutral-500'"
      :aria-label="`${n} ${n === 1 ? 'star' : 'stars'}`"
      :aria-pressed="stars === n"
      @click="rate(n)"
    >
      <Icon :name="icon(n)" class="size-6" />
    </button>
  </div>
</template>
