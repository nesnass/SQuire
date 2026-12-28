<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { t } from '@/i18n'
import { artworkUrl } from '@/lms/format'
import usePlayerStore from '@/store/usePlayerStore'
import type { Route } from './browse/nav'
import BottomSheet from './BottomSheet.vue'
import NowPlayingBody from './NowPlayingBody.vue'
import { coverInFlight, lift, miniBar, miniCover } from './nowPlayingCard'

const emit = defineEmits<{ close: []; queue: []; outputs: [roomId: string]; go: [route: Route] }>()
const { getters } = usePlayerStore()

const body = ref<InstanceType<typeof NowPlayingBody> | null>(null)
const track = getters.currentTrack

// While the sheet moves, a copy of the cover travels between its place in the mini player and the one in here.
// A copy, because the sheet's scroller would cut off its own
interface Flight {
  small: DOMRect
  left: number
  top: number
  size: number
}
const flight = ref<Flight | null>(null)
const moving = ref(false)
// 0 when open, 1 at the mini player
const part = ref(0)

const SMALL_CORNER = 8
const LARGE_CORNER = 16

function takeOff(): Flight | null {
  const cover = body.value?.coverBox
  const small = miniCover.value?.getBoundingClientRect()
  if (!cover || !small?.width || body.value?.showLyrics || !artworkUrl(track.value, 120)) return null
  const large = cover.getBoundingClientRect()
  // Relative to the sheet, which is already on the move
  const sheetTop = cover.closest('[role=dialog]')?.getBoundingClientRect().top ?? 0
  return { small, left: large.left, top: large.top - sheetTop, size: large.width }
}

function onMove(at: { y: number; travel: number } | null) {
  if (at && !moving.value) flight.value = takeOff()
  if (!at) flight.value = null
  moving.value = Boolean(at)
  coverInFlight.value = Boolean(flight.value)
  if (at) part.value = at.y / at.travel
}

const flightStyle = computed(() => {
  if (!flight.value) return undefined
  const { small, left, top, size } = flight.value
  const p = part.value
  const scale = 1 - p * (1 - small.width / size)
  return {
    left: `${left}px`,
    top: `${top}px`,
    width: `${size}px`,
    height: `${size}px`,
    transform: `translate(${(small.left - left) * p}px, ${(small.top - top) * p}px) scale(${scale})`,
    borderRadius: `${(LARGE_CORNER + (SMALL_CORNER - LARGE_CORNER) * p) / scale}px`,
  }
})

onBeforeUnmount(() => {
  coverInFlight.value = false
  lift.value = null
})
</script>

<template>
  <BottomSheet
    :label="t('nowPlaying.title')"
    full
    :travel="() => miniBar?.getBoundingClientRect().top ?? 0"
    :lift="lift"
    @move="onMove"
    @close="emit('close')"
  >
    <template #default="{ close, pull }">
      <NowPlayingBody
        ref="body"
        closable
        :pull="pull"
        :away-by="flight ? part : undefined"
        @close="close"
        @queue="emit('queue')"
        @outputs="emit('outputs', $event)"
        @go="emit('go', $event)"
      />
    </template>
    <template #over>
      <div
        v-if="flight"
        class="pointer-events-none absolute origin-top-left overflow-hidden bg-neutral-800 shadow-2xl"
        :style="flightStyle"
        aria-hidden="true"
      >
        <!-- The mini player's image is loaded already, so there is something to see while the large one arrives -->
        <img :src="artworkUrl(track, 120)" alt="" class="absolute inset-0 size-full object-cover" />
        <img :src="artworkUrl(track, 800)" alt="" class="absolute inset-0 size-full object-cover" />
      </div>
    </template>
  </BottomSheet>
</template>
