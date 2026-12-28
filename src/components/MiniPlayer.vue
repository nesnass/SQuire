<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watchEffect } from 'vue'
import { t } from '@/i18n'
import usePlayerStore from '@/store/usePlayerStore'
import { artworkUrl } from '@/lms/format'
import { completes, reducedMotion, startDrag, type Drag } from './drag'
import Icon from './Icon.vue'
import { coverInFlight, lift, miniBar, miniCover } from './nowPlayingCard'
import SkipIcon from './SkipIcon.vue'
import Spinner from './Spinner.vue'
import { useTransport } from './useTransport'

const props = defineProps<{ offline?: boolean }>()
const emit = defineEmits<{ open: [] }>()
const { getters, actions } = usePlayerStore()

const OPEN_PX = 100

const bar = ref<HTMLElement | null>(null)
const cover = ref<HTMLElement | null>(null)
watchEffect(
  () => {
    miniBar.value = bar.value
    miniCover.value = cover.value
  },
  { flush: 'post' },
)

const track = getters.currentTrack
const { mode, nextStation, next } = useTransport()
const progress = computed(() => (getters.duration.value ? (getters.position.value / getters.duration.value) * 100 : 0))

// Pulled up, now playing opens with the finger. The touch stays with this element, though the sheet covers it
let drag: Drag | null = null
let pulling = false

function onTouchStart(event: TouchEvent) {
  if (event.touches.length > 1) return letGo(false, 0)
  drag = startDrag(event.touches[0].clientX, event.touches[0].clientY, event.timeStamp)
}

function onTouchMove(event: TouchEvent) {
  if (!drag) return
  drag.move(event.touches[0].clientX, event.touches[0].clientY, event.timeStamp)
  if (!pulling) {
    if (-drag.dy <= Math.abs(drag.dx)) return void (drag = null)
    pulling = true
  }
  event.preventDefault()
  if (reducedMotion()) return
  lift.value = { up: Math.max(0, -drag.dy) }
  emit('open')
}

function onTouchEnd(event: TouchEvent) {
  if (!drag) return
  const speed = drag.speed(event.timeStamp).y
  letGo(completes(-drag.dy, -speed, OPEN_PX), speed)
}

function letGo(open: boolean, speed: number) {
  if (pulling && lift.value) lift.value = { up: lift.value.up, released: { open, speed } }
  else if (pulling && open) emit('open')
  drag = null
  pulling = false
}

onBeforeUnmount(() => {
  miniBar.value = null
  miniCover.value = null
})
</script>

<template>
  <div
    ref="bar"
    class="mx-2 overflow-hidden rounded-2xl bg-neutral-800 shadow-lg"
    @touchstart.passive="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="letGo(false, 0)"
  >
    <div class="flex items-center gap-1 p-2">
      <button type="button" class="flex min-w-0 flex-1 items-center gap-3 text-left" @click="emit('open')">
        <img
          v-if="artworkUrl(track, 120)"
          ref="cover"
          :src="artworkUrl(track, 120)"
          alt=""
          class="size-11 shrink-0 rounded-lg bg-neutral-700 object-cover"
          :class="{ invisible: coverInFlight }"
        />
        <span v-else class="size-11 shrink-0 rounded-lg bg-neutral-700" />
        <span class="min-w-0">
          <span class="sr-only">{{ t('nowPlaying.open') }}: </span>
          <span class="block truncate text-sm font-semibold">{{ getters.activeLabel.value }}</span>
          <span class="block truncate text-sm text-neutral-400">
            <template v-if="getters.starting.value">{{ t('nowPlaying.starting') }}</template>
            <template v-else>{{ track ? [track.title, track.artist].filter(Boolean).join(' · ') : t('nowPlaying.nothingQueued') }}</template>
          </span>
        </span>
      </button>
      <button
        type="button"
        class="grid size-11 shrink-0 place-items-center rounded-full active:bg-neutral-700 disabled:opacity-40"
        :aria-label="getters.isPlaying.value ? t('play.pause') : t('play.play')"
        :disabled="props.offline"
        @click="actions.togglePlay()"
      >
        <Spinner v-if="getters.starting.value" class="size-7" />
        <Icon v-else :name="getters.isPlaying.value ? 'pause' : 'play'" class="size-7" />
      </button>
      <button
        v-if="mode === 'podcast'"
        type="button"
        class="grid size-11 shrink-0 place-items-center rounded-full active:bg-neutral-700 disabled:opacity-40"
        :aria-label="t('nowPlaying.forward', { seconds: 30 })"
        :disabled="props.offline || !getters.status.value?.can_seek"
        @click="next"
      >
        <SkipIcon :seconds="30" forward class="size-7" />
      </button>
      <button
        v-else-if="mode === 'track' || nextStation"
        type="button"
        class="grid size-11 shrink-0 place-items-center rounded-full active:bg-neutral-700 disabled:opacity-40"
        :aria-label="mode === 'radio' ? t('nowPlaying.nextStation', { name: nextStation?.name ?? '' }) : t('nowPlaying.nextTrack')"
        :disabled="props.offline"
        @click="next"
      >
        <Icon name="next" class="size-7" />
      </button>
    </div>
    <div class="h-0.5 bg-neutral-700" aria-hidden="true">
      <div class="h-full bg-accent" :style="{ width: `${progress}%` }" />
    </div>
  </div>
</template>
