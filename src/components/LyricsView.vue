<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { currentLine, type LyricLine } from '@/lms/lyrics'
import { reducedMotion } from './drag'

const props = defineProps<{ lines: LyricLine[]; position: number }>()

// Lit a touch early, as the eye needs a moment to find the line
const LEAD = 0.3
// After scrolling by hand, how long before the song takes over again
const HANDS_OFF_MS = 5000

const root = ref<HTMLElement | null>(null)
const timed = computed(() => props.lines.some((line) => line.at !== null))
const current = computed(() => currentLine(props.lines, props.position + LEAD))
let scrolledAt = -Infinity

function follow(smooth: boolean) {
  const box = root.value
  if (!box || !timed.value) return
  const line = box.querySelectorAll('p')[current.value]
  // Scrolls this box alone; scrollIntoView would move the sheet around it too
  box.scrollTo({
    top: line ? line.offsetTop - (box.clientHeight - line.offsetHeight) / 2 : 0,
    behavior: smooth && !reducedMotion() ? 'smooth' : 'instant',
  })
}

watch(current, () => performance.now() - scrolledAt > HANDS_OFF_MS && follow(true), { flush: 'post' })
watch(
  () => props.lines,
  () => {
    scrolledAt = -Infinity
    if (timed.value) follow(false)
    else root.value?.scrollTo({ top: 0 })
  },
  { flush: 'post' },
)
onMounted(() => follow(false))

function onScrolled() {
  scrolledAt = performance.now()
}
</script>

<template>
  <div
    ref="root"
    class="relative size-full overflow-y-auto overscroll-contain p-6 text-lg leading-relaxed font-semibold"
    @wheel.passive="onScrolled"
    @touchmove.passive="onScrolled"
  >
    <!-- min-h keeps the blank lines between verses -->
    <p
      v-for="(line, i) in props.lines"
      :key="i"
      class="min-h-[1lh] transition-colors duration-300 motion-reduce:transition-none"
      :class="timed && i !== current ? 'text-neutral-400' : 'text-neutral-50'"
      :aria-current="i === current ? 'true' : undefined"
    >
      {{ line.text || (timed ? '♪' : '') }}
    </p>
  </div>
</template>
