<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { completes, settle, startDrag, type Drag } from './drag'
import { openLayer } from './history'
import type { Lift } from './nowPlayingCard'
import { isTopSheet, popSheet, pushSheet, type SheetPull } from './sheetStack'

// `travel` is how far down the sheet goes when closed, for one that shrinks into something on the page rather than
// leaving the screen. `lift` is a finger already pulling it up as it opens
const props = defineProps<{ label: string; full?: boolean; travel?: () => number; lift?: Lift | null }>()
// `move` follows the sheet as it moves: how far it is from open and from closed, then null once it rests
const emit = defineEmits<{ close: []; move: [at: { y: number; travel: number } | null] }>()

const DISMISS_PX = 100
// Over the last stretch a sheet with `travel` fades into what it shrinks into
const FADE_PX = 90
const CORNER_PX = 24
const HANDLE_FADE = 10

const panel = ref<HTMLElement | null>(null)
// How far down from open; null until it can be measured
const y = ref<number | null>(null)
const travel = ref(0)
const held = ref(false)
const closing = ref(false)
let stop = () => {}
let grabbedAt = 0
let drag: Drag | null = null
let opener: HTMLElement | null = null
const id = pushSheet()

const panelStyle = computed(() => {
  if (y.value === null) return { transform: 'translateY(100%)' }
  if (!y.value) return undefined
  const corner = `${Math.min(CORNER_PX, y.value / 4)}px`
  return {
    transform: `translateY(${y.value}px)`,
    ...(props.full && { borderRadius: `${corner} ${corner} 0 0` }),
    ...(props.travel && { opacity: Math.min(1, (travel.value - y.value) / FADE_PX) }),
  }
})
// Out of the way of what travels over it as the sheet shrinks into something
const handleStyle = computed(() => (props.travel && y.value ? { opacity: Math.max(0, 1 - (y.value / travel.value) * HANDLE_FADE) } : undefined))
const dim = computed(() => (y.value === null || !travel.value ? 0 : 1 - y.value / travel.value))

// Sheets are modal, so one is always the topmost layer while open
const release = openLayer({ close: () => close(), active: () => true })

function measure() {
  travel.value = props.travel?.() || panel.value?.offsetHeight || window.innerHeight
}

function moveTo(position: number) {
  y.value = Math.min(travel.value, Math.max(0, position))
  emit('move', { y: y.value, travel: travel.value })
}

function open(speed = 0) {
  stop()
  stop = settle(y.value ?? travel.value, 0, speed, moveTo, () => {
    emit('move', null)
    onOpened()
  })
}

function close(speed = 0) {
  if (closing.value) return
  closing.value = true
  release()
  stop()
  // The content may have changed size since it opened
  measure()
  stop = settle(y.value ?? 0, travel.value, speed, moveTo, () => emit('close'))
}

// Content such as a text field may have focused itself already; keep that rather than the panel
function onOpened() {
  if (!panel.value?.contains(document.activeElement)) panel.value?.focus({ preventScroll: true })
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && isTopSheet(id)) close()
}

function onPointerDown(event: PointerEvent) {
  // Capturing the pointer sends the click to the handle instead of a button in the header, so buttons don't start drags
  if ((event.target as Element).closest('button, a, input')) return
  drag = startDrag(event.clientX, event.clientY, event.timeStamp)
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function onPointerMove(event: PointerEvent) {
  if (!drag) return
  drag.move(event.clientX, event.clientY, event.timeStamp)
  pull.by(drag.dy)
}
function onPointerUp(event: PointerEvent) {
  if (drag) pull.end(drag.speed(event.timeStamp).y)
  drag = null
}
function onPointerCancel() {
  drag = null
  pull.cancel()
}

// Also handed to the content, so a sheet can be pulled down by more than its header
const pull: SheetPull = {
  by(distance) {
    if (closing.value) return
    if (!held.value) {
      stop()
      held.value = true
      grabbedAt = y.value ?? 0
      measure()
    }
    moveTo(grabbedAt + distance)
  },
  end(speed) {
    if (!held.value) return
    held.value = false
    if (completes(y.value ?? 0, speed, DISMISS_PX)) close(speed)
    else open(speed)
  },
  cancel() {
    if (!held.value) return
    held.value = false
    open()
  },
}

function followLift(finger: Lift) {
  if (closing.value) return
  if (!finger.released) return moveTo(travel.value - finger.up)
  if (finger.released.open) open(finger.released.speed)
  else close(finger.released.speed)
}
watch(
  () => props.lift,
  (finger) => finger && followLift(finger),
)

onMounted(() => {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  measure()
  moveTo(travel.value - (props.lift?.up ?? 0))
  if (props.lift) followLift(props.lift)
  else open()
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  stop()
  release()
  popSheet(id)
  document.removeEventListener('keydown', onKey)
  // A sheet opened from this one may already hold focus; only reclaim it if focus was dropped
  if (!document.activeElement || document.activeElement === document.body) opener?.focus()
})
</script>

<template>
  <Teleport to="body">
    <!-- Once it is on its way out, the page behind can be used -->
    <div class="fixed inset-0 z-40 flex flex-col justify-end" :class="{ 'pointer-events-none': closing }">
      <div class="absolute inset-0 bg-black/60" :style="{ opacity: dim }" aria-hidden="true" @click="close()" />
      <section
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="props.label"
        tabindex="-1"
        class="relative flex flex-col overflow-clip bg-neutral-900 outline-none"
        :class="props.full ? 'h-full' : 'max-h-[85dvh] rounded-t-3xl pb-[env(safe-area-inset-bottom)]'"
        :style="panelStyle"
      >
        <div
          class="shrink-0 touch-none select-none"
          :class="props.full ? 'pt-[var(--top-pad,env(safe-area-inset-top))]' : ''"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerCancel"
        >
          <div class="mx-auto mt-2 h-1 w-10 rounded-full bg-neutral-600" :style="handleStyle" aria-hidden="true" />
          <slot name="header" :close="() => close()" />
        </div>
        <div data-scroller class="min-h-0 flex-1 overflow-y-auto">
          <slot :close="() => close()" :pull="pull" />
        </div>
      </section>
      <slot name="over" />
    </div>
  </Teleport>
</template>
